const mongoose = require("mongoose");
const colors = require("colors");

const ensureAdminKeyPartialIndex = async () => {
  try {
    const db = mongoose.connection.db;
    const collections = await db.listCollections({ name: "admins" }).toArray();
    if (!collections.length) return;

    const adminsCol = db.collection("admins");
    const indexes = await adminsCol.indexes();
    const existing = indexes.find((idx) => idx.name === "adminKey_1");

    const needsMigration =
      existing && !existing.partialFilterExpression;

    if (needsMigration) {
      await adminsCol.dropIndex("adminKey_1");
      console.log("Dropped legacy adminKey_1 sparse index".yellow);
    }

    if (!existing || needsMigration) {
      await adminsCol.createIndex(
        { adminKey: 1 },
        {
          name: "adminKey_1",
          unique: true,
          partialFilterExpression: { adminKey: { $type: "string" } },
        }
      );
      console.log("Created partial unique index on admins.adminKey".green);
    }
  } catch (idxErr) {
    console.error("Admin key index check warning:", idxErr.message);
  }
};

const ensureSuperAdmins = async () => {
  try {
    const raw = process.env.SUPER_ADMIN_EMAILS || "";
    const emails = raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (!emails.length) return;

    const adminsCol = mongoose.connection.db.collection("admins");
    const result = await adminsCol.updateMany(
      { email: { $in: emails }, isRequestApproved: true },
      { $set: { role: "SUPER_ADMIN", isActive: true } }
    );
    if (result.modifiedCount > 0) {
      console.log(
        `Promoted ${result.modifiedCount} admin(s) to SUPER_ADMIN`.green
      );
    }
  } catch (err) {
    console.error("Super admin bootstrap warning:", err.message);
  }
};

const connectDb = async () => {
  try {
    mongoose.connection.on("disconnected", () => {
      console.warn("MongoDB disconnected. Waiting to reconnect...".yellow);
    });
    mongoose.connection.on("reconnected", () => {
      console.log("MongoDB reconnected.".green);
    });
    mongoose.connection.on("error", (err) => {
      console.error("MongoDB connection error:".red, err.message);
    });

    await mongoose.connect(process.env.MONGO_URL, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      heartbeatFrequencyMS: 10000,
    });
    console.log(`MongoDB Connection Established...`.bgCyan.white);
    await ensureAdminKeyPartialIndex();
    await ensureSuperAdmins();
  } catch (error) {
    console.log(`${error}`.bgRed);
  }
};

module.exports = connectDb;
