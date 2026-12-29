const expenseGroupModel = require("../models/expenseGroupModel");
const groupExpenseModel = require("../models/groupExpenseModel");
const settlementModel = require("../models/settlementModel");
const userModel = require("../models/userModel");
const GoogleAuthUserModel = require("../models/model.user.googleAuth");
const { customAlphabet } = require("nanoid");
const sendMailThroughBrevo = require("../services/brevoEmailService");
const { sendPushToUser, sendPushToUsers } = require("../services/webPushService");
const CLIENT_URL = require("../utils/baseURL");
const groupInviteEmail = require("../utils/emailTemplates/groupInviteEmail");
const {
  round2,
  normalizeSplits,
  computeGroupBalances,
} = require("../utils/groupBalanceUtils");

const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const findRegisteredUserById = async (expenseAppUserId) =>
  (await userModel.findOne({ expenseAppUserId }).lean()) ||
  (await GoogleAuthUserModel.findOne({ expenseAppUserId }).lean());

const findRegisteredUserByEmail = async (email) => {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return null;
  const regex = new RegExp(`^${normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
  return (
    (await userModel.findOne({ email: regex }).lean()) ||
    (await GoogleAuthUserModel.findOne({ email: regex }).lean())
  );
};

const getMemberRole = (group, userId) => {
  if (!group || !userId) return null;
  if (group.createdBy === userId) return "Owner";
  const m = group.members.find(
    (mem) => mem.expenseAppUserId === userId && mem.isActive !== false
  );
  return m ? m.role : null;
};

const isGroupAdminOrOwner = (group, userId) => {
  const role = getMemberRole(group, userId);
  return role === "Owner" || role === "Admin";
};

const isGroupMember = (group, userId) => Boolean(getMemberRole(group, userId));

const generateUniqueId = async (Model, fieldName, len = 12) => {
  const nanoid = customAlphabet(alphabet, len);
  while (true) {
    const candidate = nanoid();
    const exists = await Model.findOne({ [fieldName]: candidate }).select("_id").lean();
    if (!exists) return candidate;
  }
};

const computeMemberLiveBalance = async (group) => {
  const [expenses, settlements] = await Promise.all([
    groupExpenseModel.find({ groupId: group.groupId, isActive: true }).lean(),
    settlementModel.find({ groupId: group.groupId, isActive: true }).lean(),
  ]);
  return computeGroupBalances({
    members: group.members,
    expenses,
    settlements,
  });
};

// ==================== GROUP MANAGEMENT ====================

// Create a new expense group
const createGroup = async (req, res) => {
  try {
    const {
      groupName,
      description,
      groupType,
      currency,
      defaultSplitMethod,
      settings,
      memberEmails,
    } = req.body;

    if (!groupName || !groupType) {
      return res.status(400).json({
        status: "failed",
        message: "Group name and type are required.",
      });
    }

    const creator = await findRegisteredUserById(req.user.expenseAppUserId);
    if (!creator) {
      return res.status(404).json({
        status: "failed",
        message: "User account not found.",
      });
    }

    const groupId = await generateUniqueId(expenseGroupModel, "groupId", 12);

    const groupData = {
      groupId: String(groupId),
      groupName: String(groupName).trim(),
      description: String(description || "").trim(),
      groupType,
      createdBy: req.user.expenseAppUserId,
      currency: String(currency || "INR").toUpperCase().slice(0, 3),
      defaultSplitMethod: defaultSplitMethod || "Equal",
      settings: {
        allowMemberAddExpense: settings?.allowMemberAddExpense ?? true,
        requireApprovalForExpense: settings?.requireApprovalForExpense ?? false,
        autoSettle: settings?.autoSettle ?? false,
      },
      members: [
        {
          expenseAppUserId: req.user.expenseAppUserId,
          email: String(creator.email).toLowerCase().trim(),
          name: creator.name,
          role: "Owner",
          joinedAt: new Date(),
          isActive: true,
        },
      ],
      isActive: true,
    };

    const invitedUsers = [];
    const notFoundMembers = [];
    if (Array.isArray(memberEmails) && memberEmails.length > 0) {
      const seenEmails = new Set([String(creator.email).toLowerCase().trim()]);
      for (const rawEmail of memberEmails) {
        const normalized = String(rawEmail || "").trim().toLowerCase();
        if (!normalized || seenEmails.has(normalized)) continue;
        seenEmails.add(normalized);

        const user = await findRegisteredUserByEmail(normalized);
        if (user) {
          if (groupData.members.some((m) => m.expenseAppUserId === user.expenseAppUserId)) {
            continue;
          }
          groupData.members.push({
            expenseAppUserId: user.expenseAppUserId,
            email: String(user.email).toLowerCase().trim(),
            name: user.name,
            role: "Member",
            joinedAt: new Date(),
            isActive: true,
          });
          invitedUsers.push(user);
        } else {
          notFoundMembers.push(normalized);
        }
      }
    }

    const newGroup = await expenseGroupModel.create(groupData);

    // Best-effort invite emails
    if (invitedUsers.length > 0) {
      Promise.all(
        invitedUsers.map((member) =>
          sendMailThroughBrevo({
            to: member.email,
            subject: `You've been added to a group: ${groupData.groupName}`,
            html: groupInviteEmail(
              member,
              groupData,
              creator,
              CLIENT_URL,
              process.env.EMAIL_FROM
            ),
          }).catch((err) =>
            console.error(`Failed group invite email to ${member.email}:`, err.message)
          )
        )
      ).catch(() => {});
    }

    return res.status(201).json({
      status: "success",
      message:
        notFoundMembers.length > 0
          ? `Group created! Note: ${notFoundMembers.length} email(s) were not registered users.`
          : "Group created successfully!",
      group: newGroup,
      notFoundMembers,
    });
  } catch (error) {
    console.error("Error creating group:", error);
    return res.status(500).json({
      status: "failed",
      message: error.message || "Failed to create group.",
    });
  }
};

// Get all groups for a user (enriched with unified balances + aggregate summary)
const getAllGroups = async (req, res) => {
  try {
    const { isActive, groupType } = req.query;
    const userId = req.user.expenseAppUserId;

    const query = {
      $or: [{ createdBy: userId }, { "members.expenseAppUserId": userId }],
    };
    if (isActive !== undefined) query.isActive = isActive === "true";
    if (groupType && groupType !== "ALL") query.groupType = groupType;

    const groups = await expenseGroupModel.find(query).sort({ createdAt: -1 }).lean();

    let totalSpendAll = 0;
    let totalYouOwe = 0;
    let totalYouAreOwed = 0;

    const groupsWithStats = await Promise.all(
      groups.map(async (group) => {
        const [expenses, settlements] = await Promise.all([
          groupExpenseModel.find({ groupId: group.groupId, isActive: true }).lean(),
          settlementModel.find({ groupId: group.groupId, isActive: true }).lean(),
        ]);

        const computed = computeGroupBalances({
          members: group.members,
          expenses,
          settlements,
        });

        const userBalance = computed.balancesByUser[userId] || {
          expenseAppUserId: userId,
          totalPaid: 0,
          totalOwed: 0,
          settledSent: 0,
          settledReceived: 0,
          balance: 0,
        };

        totalSpendAll = round2(totalSpendAll + computed.stats.totalExpenses);
        if (userBalance.balance > 0) {
          totalYouOwe = round2(totalYouOwe + userBalance.balance);
        } else if (userBalance.balance < 0) {
          totalYouAreOwed = round2(totalYouAreOwed + Math.abs(userBalance.balance));
        }

        return {
          ...group,
          stats: computed.stats,
          userBalance,
          myRole: getMemberRole(group, userId),
        };
      })
    );

    return res.status(200).json({
      status: "success",
      message: "Groups fetched successfully",
      groups: groupsWithStats,
      summary: {
        totalGroups: groupsWithStats.length,
        totalSpend: totalSpendAll,
        youOwe: totalYouOwe,
        youAreOwed: totalYouAreOwed,
        netBalance: round2(totalYouAreOwed - totalYouOwe), // positive = net owed to you
      },
    });
  } catch (error) {
    console.error("Error fetching groups:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch groups.",
    });
  }
};

// Get a single group by ID (full workspace payload with unified balances)
const getGroupById = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId }).lean();
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    if (!isGroupMember(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have access to this group.",
      });
    }

    const [expenses, settlements] = await Promise.all([
      groupExpenseModel.find({ groupId, isActive: true }).sort({ date: -1, createdAt: -1 }).lean(),
      settlementModel.find({ groupId, isActive: true }).sort({ createdAt: -1 }).lean(),
    ]);

    const computed = computeGroupBalances({
      members: group.members,
      expenses,
      settlements,
    });

    const userBalance = computed.balancesByUser[userId] || {
      expenseAppUserId: userId,
      totalPaid: 0,
      totalOwed: 0,
      settledSent: 0,
      settledReceived: 0,
      balance: 0,
    };

    // Enrich suggestedSettlements recipients with hasUpiId boolean (without leaking UPI IDs outside QR endpoint)
    const recipientIds = [
      ...new Set(
        (computed.suggestedSettlements || []).map((s) => s.toUser?.expenseAppUserId).filter(Boolean)
      ),
    ];
    const upiPresenceMap = new Map();
    if (recipientIds.length > 0) {
      const [regRecipients, googleRecipients] = await Promise.all([
        userModel
          .find({ expenseAppUserId: { $in: recipientIds } })
          .select("expenseAppUserId upiId")
          .lean(),
        GoogleAuthUserModel.find({ expenseAppUserId: { $in: recipientIds } })
          .select("expenseAppUserId upiId")
          .lean(),
      ]);
      for (const u of [...regRecipients, ...googleRecipients]) {
        if (u?.upiId && String(u.upiId).trim()) {
          upiPresenceMap.set(u.expenseAppUserId, true);
        }
      }
    }
    const enrichedSuggestions = (computed.suggestedSettlements || []).map((s) => ({
      ...s,
      toUser: {
        ...s.toUser,
        hasUpiId: upiPresenceMap.has(s.toUser?.expenseAppUserId),
      },
    }));

    return res.status(200).json({
      status: "success",
      message: "Group fetched successfully",
      group: {
        ...group,
        myRole: getMemberRole(group, userId),
        expenses,
        settlements,
        balances: computed.balances,
        suggestedSettlements: enrichedSuggestions,
        categoryTotals: computed.categoryTotals,
        stats: computed.stats,
        userBalance,
      },
    });
  } catch (error) {
    console.error("Error fetching group:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch group.",
    });
  }
};

// Update a group
const updateGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { groupName, description, groupType, currency, defaultSplitMethod, settings } =
      req.body;
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId });
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    if (!isGroupAdminOrOwner(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "Only owners and admins can update group settings.",
      });
    }

    if (groupName !== undefined) {
      const trimmed = String(groupName).trim();
      if (!trimmed) {
        return res.status(400).json({ status: "failed", message: "Group name cannot be empty." });
      }
      group.groupName = trimmed;
    }
    if (description !== undefined) group.description = String(description).trim();
    if (groupType !== undefined) group.groupType = groupType;
    if (currency !== undefined) group.currency = String(currency).toUpperCase().slice(0, 3);
    if (defaultSplitMethod !== undefined) group.defaultSplitMethod = defaultSplitMethod;
    if (settings !== undefined) {
      group.settings = {
        allowMemberAddExpense:
          settings.allowMemberAddExpense ?? group.settings?.allowMemberAddExpense ?? true,
        requireApprovalForExpense:
          settings.requireApprovalForExpense ?? group.settings?.requireApprovalForExpense ?? false,
        autoSettle: settings.autoSettle ?? group.settings?.autoSettle ?? false,
      };
    }

    await group.save();

    return res.status(200).json({
      status: "success",
      message: "Group updated successfully!",
      group,
    });
  } catch (error) {
    console.error("Error updating group:", error);
    return res.status(500).json({
      status: "failed",
      message: error.message || "Failed to update group.",
    });
  }
};

// Add members to a group (case-insensitive + supports both Email & Google OAuth inviters)
const addMembers = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { memberEmails } = req.body;
    const userId = req.user.expenseAppUserId;

    if (!Array.isArray(memberEmails) || memberEmails.length === 0) {
      return res.status(400).json({
        status: "failed",
        message: "Please provide at least one member email address.",
      });
    }

    const group = await expenseGroupModel.findOne({ groupId });
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    if (!isGroupAdminOrOwner(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "Only owners and admins can invite new members.",
      });
    }

    const existingEmails = new Set(
      group.members.map((m) => String(m.email || "").toLowerCase().trim())
    );
    const seenInput = new Set();
    const addedMembers = [];
    const addedMemberUsers = [];
    const alreadyInGroup = [];
    const notFound = [];

    for (const rawEmail of memberEmails) {
      const normalized = String(rawEmail || "").trim().toLowerCase();
      if (!normalized || seenInput.has(normalized)) continue;
      seenInput.add(normalized);

      if (existingEmails.has(normalized)) {
        alreadyInGroup.push(normalized);
        continue;
      }

      const user = await findRegisteredUserByEmail(normalized);
      if (user) {
        if (group.members.some((m) => m.expenseAppUserId === user.expenseAppUserId)) {
          alreadyInGroup.push(normalized);
          continue;
        }
        addedMembers.push(String(user.email).toLowerCase().trim());
        addedMemberUsers.push(user);
      } else {
        notFound.push(normalized);
      }
    }

    if (addedMembers.length === 0) {
      return res.status(400).json({
        status: "failed",
        message:
          alreadyInGroup.length > 0 && notFound.length === 0
            ? "Provided user(s) are already members of this group."
            : "No registered users found for the provided email(s). Invitees must have an ExpensePro account.",
        alreadyInGroup,
        notFound,
      });
    }

    addedMemberUsers.forEach((user) => {
      group.members.push({
        expenseAppUserId: user.expenseAppUserId,
        email: String(user.email).toLowerCase().trim(),
        name: user.name,
        role: "Member",
        joinedAt: new Date(),
        isActive: true,
      });
    });

    await group.save();

    // Lookup inviter across BOTH email & Google OAuth collections
    const inviter = await findRegisteredUserById(userId);
    Promise.all(
      addedMemberUsers.map((member) =>
        sendMailThroughBrevo({
          to: member.email,
          subject: `You've been added to a group: ${group.groupName}`,
          html: groupInviteEmail(
            member,
            group,
            inviter || { name: "A group admin", email: process.env.EMAIL_FROM || "" },
            CLIENT_URL,
            process.env.EMAIL_FROM
          ),
        }).catch((err) =>
          console.error(`Failed group invite email to ${member.email}:`, err.message)
        )
      )
    ).catch(() => {});

    return res.status(200).json({
      status: "success",
      message:
        notFound.length > 0
          ? `Added ${addedMembers.length} member(s). ${notFound.length} email(s) not registered.`
          : `Added ${addedMembers.length} member${addedMembers.length === 1 ? "" : "s"} successfully!`,
      addedMembers,
      alreadyInGroup,
      notFound,
      group,
    });
  } catch (error) {
    console.error("Error adding members:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to add members.",
    });
  }
};

// Update member role (Owner only: Admin <-> Member)
const updateMemberRole = async (req, res) => {
  try {
    const { groupId, memberId } = req.params;
    const { role } = req.body;
    const userId = req.user.expenseAppUserId;

    if (!["Admin", "Member"].includes(role)) {
      return res.status(400).json({
        status: "failed",
        message: "Role must be either Admin or Member.",
      });
    }

    const group = await expenseGroupModel.findOne({ groupId });
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    if (group.createdBy !== userId) {
      return res.status(403).json({
        status: "failed",
        message: "Only the group owner can change member roles.",
      });
    }

    const target = group.members.find((m) => m.expenseAppUserId === memberId);
    if (!target) {
      return res.status(404).json({ status: "failed", message: "Member not found." });
    }
    if (target.role === "Owner") {
      return res.status(400).json({
        status: "failed",
        message: "Cannot change the group owner's role.",
      });
    }

    target.role = role;
    await group.save();

    return res.status(200).json({
      status: "success",
      message: `${target.name}'s role updated to ${role}.`,
      group,
    });
  } catch (error) {
    console.error("Error updating member role:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update member role.",
    });
  }
};

// Remove member from group (blocked if unsettled balance exists!)
const removeMember = async (req, res) => {
  try {
    const { groupId, memberId } = req.params;
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId });
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    if (!isGroupAdminOrOwner(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "Only owners and admins can remove members.",
      });
    }

    const memberToRemove = group.members.find((m) => m.expenseAppUserId === memberId);
    if (!memberToRemove) {
      return res.status(404).json({ status: "failed", message: "Member not found." });
    }
    if (memberToRemove.role === "Owner" || group.createdBy === memberId) {
      return res.status(400).json({
        status: "failed",
        message: "Cannot remove the group owner.",
      });
    }

    // Prevent orphaning unsettled debts
    const computed = await computeMemberLiveBalance(group);
    const bal = computed.balancesByUser[memberId]?.balance || 0;
    if (Math.abs(bal) > 0.01) {
      const label = bal > 0 ? `owes ${group.currency} ${bal.toFixed(2)}` : `is owed ${group.currency} ${Math.abs(bal).toFixed(2)}`;
      return res.status(400).json({
        status: "failed",
        message: `Cannot remove ${memberToRemove.name} because they still have an unsettled balance (${label}). Settle up first.`,
      });
    }

    group.members = group.members.filter((m) => m.expenseAppUserId !== memberId);
    await group.save();

    return res.status(200).json({
      status: "success",
      message: `${memberToRemove.name} removed from the group.`,
      group,
    });
  } catch (error) {
    console.error("Error removing member:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to remove member.",
    });
  }
};

// Leave group voluntarily (non-owner only, must be settled)
const leaveGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId });
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    if (group.createdBy === userId) {
      return res.status(400).json({
        status: "failed",
        message: "Group owners cannot leave the group. Delete the group instead.",
      });
    }

    const me = group.members.find((m) => m.expenseAppUserId === userId);
    if (!me) {
      return res.status(404).json({ status: "failed", message: "You are not a member of this group." });
    }

    const computed = await computeMemberLiveBalance(group);
    const myBal = computed.balancesByUser[userId]?.balance || 0;
    if (Math.abs(myBal) > 0.01) {
      const label = myBal > 0 ? `owe ${group.currency} ${myBal.toFixed(2)}` : `are owed ${group.currency} ${Math.abs(myBal).toFixed(2)}`;
      return res.status(400).json({
        status: "failed",
        message: `Please settle your balance before leaving (you currently ${label}).`,
      });
    }

    group.members = group.members.filter((m) => m.expenseAppUserId !== userId);
    await group.save();

    return res.status(200).json({
      status: "success",
      message: `You left "${group.groupName}".`,
    });
  } catch (error) {
    console.error("Error leaving group:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to leave group.",
    });
  }
};

// Delete a group (hard delete: group + expenses + settlements)
const deleteGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId });
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    if (group.createdBy !== userId) {
      return res.status(403).json({
        status: "failed",
        message: "Only the group owner can delete this group.",
      });
    }

    await Promise.all([
      groupExpenseModel.deleteMany({ groupId }),
      settlementModel.deleteMany({ groupId }),
      expenseGroupModel.deleteOne({ groupId }),
    ]);

    return res.status(200).json({
      status: "success",
      message: "Group deleted successfully.",
    });
  } catch (error) {
    console.error("Error deleting group:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to delete group.",
    });
  }
};

// ==================== GROUP EXPENSE MANAGEMENT ====================

// Add expense to a group
const addExpense = async (req, res) => {
  try {
    const {
      groupId: groupIdFromBody,
      expenseName,
      description,
      amount,
      category,
      date,
      splitMethod,
      splits,
      paidBy,
    } = req.body;

    const groupId = req.params.groupId || groupIdFromBody;

    if (!groupId || !expenseName || !amount || !category || !paidBy?.expenseAppUserId) {
      return res.status(400).json({
        status: "failed",
        message: "Expense name, amount, category, and payer are required.",
      });
    }

    const group = await expenseGroupModel.findOne({ groupId, isActive: true });
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    const userId = req.user.expenseAppUserId;
    const role = getMemberRole(group, userId);
    if (!role) {
      return res.status(403).json({
        status: "failed",
        message: "You must be a member of this group to add expenses.",
      });
    }

    // Enforce group permission toggle
    if (
      role === "Member" &&
      group.settings &&
      group.settings.allowMemberAddExpense === false
    ) {
      return res.status(403).json({
        status: "failed",
        message: "Only group owners and admins are allowed to add expenses in this group.",
      });
    }

    // Ensure paidBy is an active member
    const payerMember = group.members.find(
      (m) => m.expenseAppUserId === paidBy.expenseAppUserId && m.isActive !== false
    );
    if (!payerMember) {
      return res.status(400).json({
        status: "failed",
        message: "Selected payer must be an active member of this group.",
      });
    }

    const splitMethodToUse = splitMethod || group.defaultSplitMethod || "Equal";
    let processedSplits;
    try {
      processedSplits = normalizeSplits({
        amount: Number(amount),
        splitMethod: splitMethodToUse,
        members: group.members,
        splits,
        paidByUserId: payerMember.expenseAppUserId,
      });
    } catch (splitErr) {
      return res.status(400).json({ status: "failed", message: splitErr.message });
    }

    const requiresApproval =
      Boolean(group.settings?.requireApprovalForExpense) && role === "Member";

    const expenseId = await generateUniqueId(groupExpenseModel, "expenseId", 12);

    const newExpense = new groupExpenseModel({
      expenseId,
      groupId,
      addedBy: userId,
      expenseName: String(expenseName).trim(),
      description: String(description || "").trim(),
      amount: round2(amount),
      currency: group.currency,
      category: String(category).trim(),
      date: date ? new Date(date) : new Date(),
      splitMethod: splitMethodToUse,
      splits: processedSplits,
      paidBy: {
        expenseAppUserId: payerMember.expenseAppUserId,
        name: payerMember.name,
        email: payerMember.email,
      },
      requiresApproval,
      isActive: true,
    });

    await newExpense.save();

    // Non-blocking Web Push alert to all other active group members
    const notifyUserIds = (group.members || [])
      .filter((m) => m.isActive !== false && m.expenseAppUserId !== userId)
      .map((m) => m.expenseAppUserId);
    if (notifyUserIds.length > 0) {
      const sym = group.currency === "USD" ? "$" : group.currency === "EUR" ? "€" : group.currency === "GBP" ? "£" : "₹";
      void sendPushToUsers(
        notifyUserIds,
        {
          title: `New expense in ${group.groupName}`,
          body: `${payerMember.name} paid ${sym}${round2(amount).toLocaleString("en-IN")} for ${String(expenseName).trim()}${requiresApproval ? " (pending approval)" : ""}.`,
          url: `/user/groups/${groupId}`,
          tag: `group-${groupId}-expense-${expenseId}`,
        },
        { category: "groupExpenses" }
      );
    }

    return res.status(201).json({
      status: "success",
      message: requiresApproval
        ? "Expense added and pending admin approval."
        : "Expense added successfully!",
      expense: newExpense,
    });
  } catch (error) {
    console.error("Error adding expense:", error);
    return res.status(500).json({
      status: "failed",
      message: error.message || "Failed to add expense.",
    });
  }
};

// Get all expenses for a group
const getGroupExpenses = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { isSettled, dateFrom, dateTo } = req.query;
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId, isActive: true }).lean();
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    if (!isGroupMember(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have access to this group.",
      });
    }

    const query = { groupId, isActive: true };
    if (isSettled !== undefined) query.isSettled = isSettled === "true";
    if (dateFrom || dateTo) {
      query.date = {};
      if (dateFrom) query.date.$gte = new Date(dateFrom);
      if (dateTo) query.date.$lte = new Date(dateTo);
    }

    const expenses = await groupExpenseModel
      .find(query)
      .sort({ date: -1, createdAt: -1 })
      .lean();

    return res.status(200).json({
      status: "success",
      message: "Expenses fetched successfully",
      expenses,
    });
  } catch (error) {
    console.error("Error fetching expenses:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch expenses.",
    });
  }
};

// Update expense (properly recalculates splits when amount/splitMethod/paidBy change)
const updateExpense = async (req, res) => {
  try {
    const { expenseId } = req.params;
    const userId = req.user.expenseAppUserId;

    const expense = await groupExpenseModel.findOne({ expenseId, isActive: true });
    if (!expense) {
      return res.status(404).json({ status: "failed", message: "Expense not found." });
    }

    const group = await expenseGroupModel.findOne({ groupId: expense.groupId });
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }

    const isCreator = expense.addedBy === userId;
    const isAdmin = isGroupAdminOrOwner(group, userId);
    const isPaidBy = expense.paidBy?.expenseAppUserId === userId;
    const keys = Object.keys(req.body || {});
    const onlySettledUpdate = keys.length > 0 && keys.every((k) => k === "isSettled");

    if (!isCreator && !isAdmin && !(onlySettledUpdate && isPaidBy)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have permission to update this expense.",
      });
    }

    const {
      expenseName,
      description,
      amount,
      category,
      date,
      splitMethod,
      splits,
      paidBy,
      isSettled,
    } = req.body;

    if (expenseName !== undefined) expense.expenseName = String(expenseName).trim();
    if (description !== undefined) expense.description = String(description).trim();
    if (category !== undefined) expense.category = String(category).trim();
    if (date !== undefined) expense.date = new Date(date);

    const amountChanged = amount !== undefined && Number(amount) !== expense.amount;
    const methodChanged = splitMethod !== undefined && splitMethod !== expense.splitMethod;
    const paidByChanged =
      paidBy?.expenseAppUserId &&
      paidBy.expenseAppUserId !== expense.paidBy?.expenseAppUserId;

    if (amount !== undefined) expense.amount = round2(amount);
    if (splitMethod !== undefined) expense.splitMethod = splitMethod;
    if (paidBy?.expenseAppUserId) {
      const payerMember = group.members.find(
        (m) => m.expenseAppUserId === paidBy.expenseAppUserId && m.isActive !== false
      );
      if (!payerMember) {
        return res.status(400).json({
          status: "failed",
          message: "Selected payer must be an active member of this group.",
        });
      }
      expense.paidBy = {
        expenseAppUserId: payerMember.expenseAppUserId,
        name: payerMember.name,
        email: payerMember.email,
      };
    }

    if (splits !== undefined || amountChanged || methodChanged || paidByChanged) {
      try {
        expense.splits = normalizeSplits({
          amount: expense.amount,
          splitMethod: expense.splitMethod,
          members: group.members,
          splits: splits !== undefined ? splits : expense.splits,
          paidByUserId: expense.paidBy.expenseAppUserId,
        });
      } catch (splitErr) {
        return res.status(400).json({ status: "failed", message: splitErr.message });
      }
    }

    if (isSettled !== undefined) {
      expense.isSettled = Boolean(isSettled);
      expense.settledAt = isSettled ? new Date() : null;
    }

    await expense.save();

    return res.status(200).json({
      status: "success",
      message: "Expense updated successfully!",
      expense,
    });
  } catch (error) {
    console.error("Error updating expense:", error);
    return res.status(500).json({
      status: "failed",
      message: error.message || "Failed to update expense.",
    });
  }
};

// Delete expense (soft delete)
const deleteExpense = async (req, res) => {
  try {
    const { expenseId } = req.params;
    const userId = req.user.expenseAppUserId;

    const expense = await groupExpenseModel.findOne({ expenseId, isActive: true });
    if (!expense) {
      return res.status(404).json({ status: "failed", message: "Expense not found." });
    }

    const group = await expenseGroupModel.findOne({ groupId: expense.groupId });
    if (expense.addedBy !== userId && !isGroupAdminOrOwner(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have permission to delete this expense.",
      });
    }

    expense.isActive = false;
    await expense.save();

    return res.status(200).json({
      status: "success",
      message: "Expense deleted successfully.",
    });
  } catch (error) {
    console.error("Error deleting expense:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to delete expense.",
    });
  }
};

// Approve expense (Owner / Admin)
const approveExpense = async (req, res) => {
  try {
    const { expenseId } = req.params;
    const userId = req.user.expenseAppUserId;

    const expense = await groupExpenseModel.findOne({ expenseId, isActive: true });
    if (!expense) {
      return res.status(404).json({ status: "failed", message: "Expense not found." });
    }

    const group = await expenseGroupModel.findOne({ groupId: expense.groupId });
    if (!isGroupAdminOrOwner(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "Only owners and admins can approve expenses.",
      });
    }

    const alreadyApproved = expense.approvedBy.some(
      (a) => a.expenseAppUserId === userId
    );
    if (!alreadyApproved) {
      expense.approvedBy.push({ expenseAppUserId: userId, approvedAt: new Date() });
    }
    expense.requiresApproval = false;
    await expense.save();

    return res.status(200).json({
      status: "success",
      message: "Expense approved successfully!",
      expense,
    });
  } catch (error) {
    console.error("Error approving expense:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to approve expense.",
    });
  }
};

// ==================== SETTLEMENT MANAGEMENT ====================

// Calculate settlements (unified engine)
const calculateSettlements = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId, isActive: true }).lean();
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }
    if (!isGroupMember(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have access to this group.",
      });
    }

    const computed = await computeMemberLiveBalance(group);

    return res.status(200).json({
      status: "success",
      message: "Settlements calculated successfully",
      balances: computed.balances,
      suggestedSettlements: computed.suggestedSettlements,
    });
  } catch (error) {
    console.error("Error calculating settlements:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to calculate settlements.",
    });
  }
};

// Create a settlement (supports markCompleted immediately for smooth UPI/Cash UX)
const createSettlement = async (req, res) => {
  try {
    const groupId = req.params.groupId || req.body.groupId;
    const {
      fromUserId,
      toUserId,
      amount,
      paymentMethod,
      notes,
      expenseIds,
      markCompleted,
    } = req.body;
    const userId = req.user.expenseAppUserId;

    if (!groupId || !fromUserId || !toUserId || amount == null || amount === "") {
      return res.status(400).json({
        status: "failed",
        message: "From user, to user, and amount are required.",
      });
    }

    if (fromUserId === toUserId) {
      return res.status(400).json({
        status: "failed",
        message: "Payer and recipient cannot be the same person.",
      });
    }

    const numAmount = round2(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({
        status: "failed",
        message: "Settlement amount must be greater than 0.",
      });
    }

    const group = await expenseGroupModel.findOne({ groupId, isActive: true });
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }
    if (!isGroupMember(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have access to this group.",
      });
    }

    const fromUser = group.members.find((m) => m.expenseAppUserId === fromUserId);
    const toUser = group.members.find((m) => m.expenseAppUserId === toUserId);
    if (!fromUser || !toUser) {
      return res.status(400).json({
        status: "failed",
        message: "Selected members were not found in this group.",
      });
    }

    const settlementId = await generateUniqueId(settlementModel, "settlementId", 12);
    const isCompletedNow = Boolean(markCompleted);

    const newSettlement = new settlementModel({
      settlementId,
      groupId,
      fromUser: {
        expenseAppUserId: fromUser.expenseAppUserId,
        name: fromUser.name,
        email: fromUser.email,
      },
      toUser: {
        expenseAppUserId: toUser.expenseAppUserId,
        name: toUser.name,
        email: toUser.email,
      },
      amount: numAmount,
      currency: group.currency,
      status: isCompletedNow ? "Completed" : "Pending",
      settledAt: isCompletedNow ? new Date() : null,
      paymentMethod: paymentMethod || null,
      notes: String(notes || "").trim(),
      expenseIds: Array.isArray(expenseIds) ? expenseIds : [],
      isActive: true,
    });

    await newSettlement.save();

    if (isCompletedNow && newSettlement.expenseIds.length > 0) {
      await groupExpenseModel.updateMany(
        { expenseId: { $in: newSettlement.expenseIds } },
        { $set: { isSettled: true, settledAt: new Date() } }
      );
    }

    // Non-blocking Web Push alert to the settlement recipient (and payer if triggered by someone else)
    const targetRecipient = toUser.expenseAppUserId !== userId ? toUser.expenseAppUserId : null;
    if (targetRecipient) {
      const sym = group.currency === "USD" ? "$" : group.currency === "EUR" ? "€" : group.currency === "GBP" ? "£" : "₹";
      void sendPushToUser(
        targetRecipient,
        {
          title: `Settlement in ${group.groupName}`,
          body: `${fromUser.name} recorded a ${isCompletedNow ? "completed" : "pending"} payment of ${sym}${numAmount.toLocaleString("en-IN")} to you.`,
          url: `/user/groups/${groupId}`,
          tag: `group-${groupId}-settlement-${settlementId}`,
        },
        { category: "groupExpenses" }
      );
    }

    return res.status(201).json({
      status: "success",
      message: isCompletedNow
        ? "Payment recorded and balances updated!"
        : "Settlement recorded as pending.",
      settlement: newSettlement,
    });
  } catch (error) {
    console.error("Error creating settlement:", error);
    return res.status(500).json({
      status: "failed",
      message: error.message || "Failed to record settlement.",
    });
  }
};

// Get all settlements for a group
const getSettlements = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { status } = req.query;
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId, isActive: true }).lean();
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }
    if (!isGroupMember(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have access to this group.",
      });
    }

    const query = { groupId, isActive: true };
    if (status) query.status = status;

    const settlements = await settlementModel.find(query).sort({ createdAt: -1 }).lean();

    return res.status(200).json({
      status: "success",
      message: "Settlements fetched successfully",
      settlements,
    });
  } catch (error) {
    console.error("Error fetching settlements:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch settlements.",
    });
  }
};

// Update settlement status (uses .save() so settledAt pre-save hook executes properly!)
const updateSettlementStatus = async (req, res) => {
  try {
    const { settlementId } = req.params;
    const { status, paymentMethod, notes } = req.body;
    const userId = req.user.expenseAppUserId;

    const settlement = await settlementModel.findOne({ settlementId, isActive: true });
    if (!settlement) {
      return res.status(404).json({ status: "failed", message: "Settlement not found." });
    }

    const group = await expenseGroupModel.findOne({ groupId: settlement.groupId, isActive: true });
    if (!group || !isGroupMember(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have access to this settlement.",
      });
    }

    // Only involved payer, payee, or group Owner/Admin can change status
    const isInvolved =
      settlement.fromUser?.expenseAppUserId === userId ||
      settlement.toUser?.expenseAppUserId === userId;
    if (!isInvolved && !isGroupAdminOrOwner(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "Only the payer, payee, or a group admin can update this settlement.",
      });
    }

    if (status !== undefined) {
      settlement.status = status;
      if (status === "Completed") settlement.settledAt = new Date();
      else if (status === "Pending") settlement.settledAt = null;
    }
    if (paymentMethod !== undefined) settlement.paymentMethod = paymentMethod;
    if (notes !== undefined) settlement.notes = String(notes).trim();

    await settlement.save();

    if (status === "Completed" && settlement.expenseIds?.length > 0) {
      await groupExpenseModel.updateMany(
        { expenseId: { $in: settlement.expenseIds } },
        { $set: { isSettled: true, settledAt: new Date() } }
      );
    }

    return res.status(200).json({
      status: "success",
      message: "Settlement updated successfully!",
      settlement,
    });
  } catch (error) {
    console.error("Error updating settlement:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to update settlement.",
    });
  }
};

// Delete / remove a pending settlement (or Owner/Admin cancels any)
const deleteSettlement = async (req, res) => {
  try {
    const { settlementId } = req.params;
    const userId = req.user.expenseAppUserId;

    const settlement = await settlementModel.findOne({ settlementId, isActive: true });
    if (!settlement) {
      return res.status(404).json({ status: "failed", message: "Settlement not found." });
    }

    const group = await expenseGroupModel.findOne({ groupId: settlement.groupId, isActive: true });
    if (!group || !isGroupMember(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have access to this settlement.",
      });
    }

    const isInvolved =
      settlement.fromUser?.expenseAppUserId === userId ||
      settlement.toUser?.expenseAppUserId === userId;
    if (!isInvolved && !isGroupAdminOrOwner(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have permission to delete this settlement.",
      });
    }

    settlement.isActive = false;
    await settlement.save();

    return res.status(200).json({
      status: "success",
      message: "Settlement removed.",
    });
  } catch (error) {
    console.error("Error deleting settlement:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to delete settlement.",
    });
  }
};

// Get group dashboard/summary (unified engine)
const getGroupDashboard = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId, isActive: true }).lean();
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }
    if (!isGroupMember(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have access to this group.",
      });
    }

    const [expenses, settlements] = await Promise.all([
      groupExpenseModel.find({ groupId, isActive: true }).sort({ date: -1 }).lean(),
      settlementModel.find({ groupId, isActive: true }).sort({ createdAt: -1 }).lean(),
    ]);

    const computed = computeGroupBalances({
      members: group.members,
      expenses,
      settlements,
    });

    const userBalance = computed.balancesByUser[userId] || {
      expenseAppUserId: userId,
      totalPaid: 0,
      totalOwed: 0,
      settledSent: 0,
      settledReceived: 0,
      balance: 0,
    };

    return res.status(200).json({
      status: "success",
      message: "Group dashboard fetched successfully",
      dashboard: {
        group,
        stats: computed.stats,
        recentExpenses: expenses.slice(0, 10),
        recentSettlements: settlements.slice(0, 10),
        categoryTotals: computed.categoryTotals,
        balances: computed.balances,
        suggestedSettlements: computed.suggestedSettlements,
        userBalance,
      },
    });
  } catch (error) {
    console.error("Error fetching group dashboard:", error);
    return res.status(500).json({
      status: "failed",
      message: "Failed to fetch group dashboard.",
    });
  }
};

// POST /api/v1/groups/:groupId/settlements/upi-qr
// Generates a local PNG QR code + standards-compliant upi://pay?... deep link (zero external QR APIs!)
const generateSettlementUpiQr = async (req, res) => {
  try {
    const { isValidUpiId, normalizeUpiId, generateUpiQrDataUrl } = require("../utils/upiUtils");
    const { groupId } = req.params;
    const { toUserId, amount, note, customUpiId } = req.body || {};
    const userId = req.user.expenseAppUserId;

    const group = await expenseGroupModel.findOne({ groupId, isActive: true }).lean();
    if (!group) {
      return res.status(404).json({ status: "failed", message: "Group not found." });
    }
    if (!isGroupMember(group, userId)) {
      return res.status(403).json({
        status: "failed",
        message: "You don't have access to this group.",
      });
    }

    const recipientMember = (group.members || []).find(
      (m) => m.expenseAppUserId === toUserId && m.isActive !== false
    );
    if (!recipientMember) {
      return res.status(404).json({
        status: "failed",
        message: "Recipient member not found in this group.",
      });
    }

    const numAmount = round2(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({
        status: "failed",
        message: "Settlement amount must be greater than zero.",
      });
    }

    let resolvedUpiId = "";
    let source = "profile";
    if (customUpiId && String(customUpiId).trim()) {
      resolvedUpiId = normalizeUpiId(customUpiId);
      if (!isValidUpiId(resolvedUpiId)) {
        return res.status(400).json({
          status: "failed",
          message: "Please enter a valid UPI ID (e.g. name@okaxis or 9876543210@ybl).",
        });
      }
      source = "custom";
    } else {
      const recipientUser = await findRegisteredUserById(toUserId);
      resolvedUpiId = normalizeUpiId(recipientUser?.upiId || "");
      if (!resolvedUpiId || !isValidUpiId(resolvedUpiId)) {
        return res.status(200).json({
          status: "missing_upi",
          message: `${recipientMember.name} hasn't saved a UPI ID yet. Enter one below to generate the QR code.`,
          recipientName: recipientMember.name,
          amount: numAmount,
        });
      }
    }

    const qrResult = await generateUpiQrDataUrl({
      upiId: resolvedUpiId,
      payeeName: recipientMember.name,
      amount: numAmount,
      note: note || `ExpensePro ${group.groupName}`,
    });

    return res.status(200).json({
      status: "success",
      source,
      ...qrResult,
    });
  } catch (error) {
    console.error("generateSettlementUpiQr error:", error);
    return res.status(500).json({
      status: "failed",
      message: error.message || "Failed to generate UPI QR code.",
    });
  }
};

module.exports = {
  createGroup,
  getAllGroups,
  getGroupById,
  updateGroup,
  addMembers,
  updateMemberRole,
  removeMember,
  leaveGroup,
  deleteGroup,
  addExpense,
  getGroupExpenses,
  updateExpense,
  deleteExpense,
  approveExpense,
  calculateSettlements,
  generateSettlementUpiQr,
  createSettlement,
  getSettlements,
  updateSettlementStatus,
  deleteSettlement,
  getGroupDashboard,
};
