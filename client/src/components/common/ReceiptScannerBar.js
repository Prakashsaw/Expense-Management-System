import React, { useState, useEffect, useRef, useMemo } from "react";
import { Button, message } from "antd";
import {
  CameraOutlined,
  UploadOutlined,
  ScanOutlined,
  CheckCircleOutlined,
  CloseOutlined,
  InfoCircleOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { BASE_URL } from "../../utils/baseURL";
import { getResponseError } from "../../utils/getResponseError";
import "./ReceiptScannerBar.css";

const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.8;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * Compresses any camera photo client-side via Canvas to max 1280px JPEG.
 * Keeps mobile uploads fast, tiny (~150-350 KB), and private.
 */
const compressImageToBase64 = (file) =>
  new Promise((resolve, reject) => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      reject(new Error("Please choose a JPEG, PNG, or WebP receipt image."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid or corrupted image file."));
      img.onload = () => {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
        resolve({
          dataUrl,
          base64: dataUrl.split(",")[1],
          mimeType: "image/jpeg",
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

const ReceiptScannerBar = ({
  categories = [],
  members = [], // Passed ONLY in Group Expense modal to enable itemized bill splitting
  onApplyDraft,
  onApplyItemSplits,
  isOpen = true,
}) => {
  const [scanning, setScanning] = useState(false);
  const [ocrQuota, setOcrQuota] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [draft, setDraft] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [itemAssignees, setItemAssignees] = useState({}); // itemId -> string[] (member userIds)

  const galleryRef = useRef(null);
  const cameraRef = useRef(null);
  const isGroupMode = members.length > 0;

  useEffect(() => {
    if (!isOpen) {
      setPreviewUrl("");
      setDraft(null);
      setErrorMsg("");
      setItemAssignees({});
    }
  }, [isOpen]);

  useEffect(() => {
    let mounted = true;
    const fetchQuota = async () => {
      try {
        const user = JSON.parse(localStorage.getItem("user") || "{}");
        if (!user?.token) return;
        const { data } = await axios.get(`${BASE_URL}/api/v1/ai/status`, {
          headers: { Authorization: `Bearer ${user.token}` },
        });
        if (mounted && data?.ocrQuota) {
          setOcrQuota(data.ocrQuota);
        }
      } catch {
        // Silent
      }
    };
    if (isOpen) fetchQuota();
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  const handleFilePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // Reset so user can re-pick same file if needed
    if (!file) return;

    try {
      setScanning(true);
      setErrorMsg("");
      setDraft(null);

      const compressed = await compressImageToBase64(file);
      setPreviewUrl(compressed.dataUrl);

      const user = JSON.parse(localStorage.getItem("user") || "{}");
      const { data } = await axios.post(
        `${BASE_URL}/api/v1/ai/receipt-scan`,
        {
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
          categories: categories.map((c) =>
            typeof c === "string" ? { name: c, type: "Expense" } : { name: c.name, type: c.type || "Expense" }
          ),
        },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );

      if (data?.ocrQuota) setOcrQuota(data.ocrQuota);
      const scanned = data?.draft || null;
      setDraft(scanned);

      // In Group Expense mode, assign every item to all members by default (1-click adjustment!)
      if (scanned?.items?.length > 0 && isGroupMode) {
        const allIds = members.map((m) => m.expenseAppUserId);
        const initMap = {};
        scanned.items.forEach((it) => {
          initMap[it.id] = [...allIds];
        });
        setItemAssignees(initMap);
      }

      onApplyDraft?.(scanned);
      message.success(
        scanned?.items?.length > 0
          ? `Receipt scanned! Found ${scanned.items.length} item${scanned.items.length === 1 ? "" : "s"}. Review before saving.`
          : "Receipt scanned & form auto-filled! Please review before saving."
      );
    } catch (err) {
      const msg = getResponseError(err, err.message || "Could not scan receipt.");
      setErrorMsg(msg);
      message.warning(msg);
    } finally {
      setScanning(false);
    }
  };

  const toggleItemMember = (itemId, memberId) => {
    setItemAssignees((prev) => {
      const current = prev[itemId] || [];
      const next = current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId];
      return { ...prev, [itemId]: next };
    });
  };

  const assignAllToEveryItem = () => {
    if (!draft?.items?.length || !isGroupMode) return;
    const allIds = members.map((m) => m.expenseAppUserId);
    const map = {};
    draft.items.forEach((it) => {
      map[it.id] = [...allIds];
    });
    setItemAssignees(map);
  };

  // Compute exact per-member share including proportional tax & discount distribution
  const computedMemberSplits = useMemo(() => {
    if (!isGroupMode || !draft?.items?.length) return {};
    const subtotalMap = {};
    members.forEach((m) => {
      subtotalMap[m.expenseAppUserId] = 0;
    });

    let assignedItemsTotal = 0;
    for (const item of draft.items) {
      const ids = (itemAssignees[item.id] || []).filter((id) => id in subtotalMap);
      if (ids.length === 0) continue;
      const perPerson = item.total / ids.length;
      ids.forEach((id) => {
        subtotalMap[id] += perPerson;
      });
      assignedItemsTotal += item.total;
    }

    const grandTotal =
      draft.total != null && draft.total > 0
        ? draft.total
        : round2(assignedItemsTotal + (draft.tax || 0) - (draft.discount || 0));

    const result = {};
    const activeIds = members
      .map((m) => m.expenseAppUserId)
      .filter((id) => subtotalMap[id] > 0);

    if (activeIds.length === 0 || assignedItemsTotal <= 0) {
      members.forEach((m) => {
        result[m.expenseAppUserId] = 0;
      });
      return result;
    }

    let running = 0;
    activeIds.forEach((id, idx) => {
      const ratio = subtotalMap[id] / assignedItemsTotal;
      const share =
        idx === activeIds.length - 1
          ? round2(grandTotal - running)
          : round2(grandTotal * ratio);
      result[id] = Math.max(0, share);
      running = round2(running + share);
    });
    return result;
  }, [isGroupMode, draft, itemAssignees, members]);

  const handleApplySplits = () => {
    if (!draft || !onApplyItemSplits) return;
    const activeIds = Object.keys(computedMemberSplits).filter(
      (id) => computedMemberSplits[id] > 0
    );
    if (activeIds.length === 0) {
      message.warning("Please assign at least 1 item to a member first.");
      return;
    }
    onApplyItemSplits({
      draft,
      splitMap: computedMemberSplits,
      selectedIds: activeIds,
    });
    message.success("Itemized splits applied! Review and click Add Expense to save.");
  };

  const clearScan = () => {
    setPreviewUrl("");
    setDraft(null);
    setErrorMsg("");
    setItemAssignees({});
  };

  return (
    <div className="rcpt-box">
      <div className="rcpt-header">
        <div className="rcpt-header-top">
          <span className="rcpt-title">
            <ScanOutlined />{" "}
            {isGroupMode ? "Scan Receipt & Split Items" : "AI Receipt Scanner"}
          </span>
          <span className="rcpt-badge">
            {ocrQuota ? `${ocrQuota.remaining}/${ocrQuota.limit} scans` : "ExpensePro AI"}
          </span>
        </div>
        <span className="rcpt-sub">
          Snap or upload a bill (JPEG/PNG/WebP). Processed in memory only — receipt photos are never saved.
        </span>
      </div>

      <input
        ref={galleryRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: "none" }}
        onChange={handleFilePicked}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        style={{ display: "none" }}
        onChange={handleFilePicked}
      />

      <div className="rcpt-actions">
        <Button
          size="middle"
          type="primary"
          icon={<CameraOutlined />}
          loading={scanning}
          onClick={() => cameraRef.current?.click()}
        >
          {scanning ? "Scanning…" : "Snap Receipt"}
        </Button>
        <Button
          size="middle"
          icon={<UploadOutlined />}
          disabled={scanning}
          onClick={() => galleryRef.current?.click()}
        >
          Upload Image
        </Button>
        {draft && (
          <Button size="small" icon={<CloseOutlined />} onClick={clearScan}>
            Clear
          </Button>
        )}
      </div>

      {draft && (
        <div className="rcpt-preview-strip">
          {previewUrl && <img src={previewUrl} alt="Receipt preview" className="rcpt-thumb" />}
          <div className="rcpt-result-meta">
            <div>
              <CheckCircleOutlined style={{ color: "#10b981", marginRight: 5 }} />
              <strong>{draft.merchant || "Scanned Receipt"}</strong>
              {draft.total != null ? ` • ${draft.currency} ${draft.total}` : ""}
            </div>
            <div className="rcpt-result-sub">
              {draft.date}
              {draft.tax > 0 ? ` • Tax: ${draft.tax}` : ""}
              {draft.discount > 0 ? ` • Discount: -${draft.discount}` : ""}
              {draft.items?.length > 0 ? ` • ${draft.items.length} items found` : ""}
            </div>
          </div>
        </div>
      )}

      {isGroupMode && draft?.items?.length > 0 && (
        <div className="rcpt-items-card">
          <div className="rcpt-items-head">
            <span>
              <TeamOutlined style={{ marginRight: 5 }} />
              Assign Items (Tax/Discount Scaled Automatically)
            </span>
            <Button size="small" onClick={assignAllToEveryItem}>
              All Equal
            </Button>
          </div>

          {draft.items.map((item) => {
            const assigned = itemAssignees[item.id] || [];
            return (
              <div key={item.id} className="rcpt-item-row">
                <div className="rcpt-item-top">
                  <span>
                    {item.name}
                    {item.qty > 1 ? ` ×${item.qty}` : ""}
                  </span>
                  <span className="rcpt-item-price">
                    {draft.currency} {item.total}
                  </span>
                </div>
                <div className="rcpt-member-chips">
                  {members.map((m) => {
                    const active = assigned.includes(m.expenseAppUserId);
                    const firstName = String(m.name || "Member").split(/\s+/)[0];
                    return (
                      <button
                        key={m.expenseAppUserId}
                        type="button"
                        className={`rcpt-member-chip ${active ? "selected" : ""}`}
                        onClick={() => toggleItemMember(item.id, m.expenseAppUserId)}
                      >
                        {active ? "✓ " : ""}
                        {firstName}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="rcpt-split-summary">
            {members.map((m) => {
              const share = computedMemberSplits[m.expenseAppUserId] || 0;
              if (share <= 0) return null;
              return (
                <span key={m.expenseAppUserId} className="rcpt-share-pill">
                  {String(m.name || "Member").split(/\s+/)[0]}: {draft.currency} {share}
                </span>
              );
            })}
          </div>

          <Button type="primary" block onClick={handleApplySplits}>
            Apply Item Splits to Expense
          </Button>
        </div>
      )}

      {errorMsg && (
        <div className="rcpt-error">
          <InfoCircleOutlined style={{ marginRight: 6 }} />
          {errorMsg}
        </div>
      )}
    </div>
  );
};

export default ReceiptScannerBar;
