import React, { useState, useRef, useEffect, useMemo } from "react";
import { Modal, Button, Input, Table, Tag, Select, Checkbox, Alert, message } from "antd";
import {
  FilePdfOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  UploadOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import { useApi } from "../../hooks/useApi";
import { useCurrency } from "../../contexts/CurrencyContext";
import { formatCurrency } from "../../utils/formatters";
import "./BankStatementImportModal.css";

const MAX_PDF_BYTES = 6 * 1024 * 1024;
const SUPPORTED_BANKS = ["HDFC", "SBI", "ICICI", "Axis", "Kotak"];

const readFileAsBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read PDF file."));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });

const BankStatementImportModal = ({
  open,
  onClose,
  allCategories = [],
  onImported,
}) => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [pdfBase64, setPdfBase64] = useState("");
  const [password, setPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [meta, setMeta] = useState(null); // { bank, parserMode, pageCount, stats }
  const [pdfQuota, setPdfQuota] = useState(null);
  const [rows, setRows] = useState([]);
  const [rememberEdits, setRememberEdits] = useState(true);
  const fileRef = useRef(null);
  const { request } = useApi();
  const { preferredCurrency, numberFormat } = useCurrency();

  useEffect(() => {
    if (!open) {
      setSelectedFile(null);
      setPdfBase64("");
      setPassword("");
      setNeedsPassword(false);
      setErrorMsg("");
      setMeta(null);
      setRows([]);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }

    request({ url: "/api/v1/ai/status", method: "GET", requiresAuth: true }).then((res) => {
      if (!res.error && res.data?.pdfQuota) {
        setPdfQuota(res.data.pdfQuota);
      }
    });
  }, [open, request]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    setMeta(null);
    setRows([]);
    setNeedsPassword(false);
    setPassword("");

    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      setErrorMsg("Please select a valid .pdf bank statement file.");
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setErrorMsg("PDF exceeds 6 MB limit. Please download a shorter date range.");
      return;
    }

    try {
      const b64 = await readFileAsBase64(file);
      setSelectedFile(file);
      setPdfBase64(b64);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleParse = async (overridePw) => {
    if (!pdfBase64 || parsing) return;
    setParsing(true);
    setErrorMsg("");

    const pwToUse = overridePw !== undefined ? overridePw : password;
    const res = await request({
      url: "/api/v1/ai/bank-statement-parse",
      method: "POST",
      data: {
        pdfBase64,
        password: pwToUse || "",
        categories: allCategories.map((c) => ({ name: c.name, type: c.type || "Both" })),
      },
      requiresAuth: true,
    });

    setParsing(false);

    if (res.error) {
      const errText = typeof res.error === "string" ? res.error : "Could not parse PDF.";
      if (/password/i.test(errText)) {
        setNeedsPassword(true);
      }
      setErrorMsg(errText);
      return;
    }

    // Clear password immediately from memory once unlocked!
    setPassword("");
    setNeedsPassword(false);
    if (res.data?.pdfQuota) setPdfQuota(res.data.pdfQuota);

    const parsedRows = Array.isArray(res.data?.rows) ? res.data.rows : [];
    setRows(parsedRows);
    setMeta({
      bank: res.data?.bank || "GENERIC",
      parserMode: res.data?.parserMode || "regex",
      pageCount: res.data?.pageCount || 1,
      stats: res.data?.stats || null,
    });

    if (parsedRows.length === 0) {
      setErrorMsg(res.data?.message || "No transaction rows detected in this PDF.");
    } else {
      const dupCount = res.data?.stats?.duplicates || 0;
      message.success(
        `Parsed ${parsedRows.length} row(s) (${res.data?.bank})${dupCount > 0 ? ` • ${dupCount} likely duplicate(s) unchecked` : ""}!`
      );
    }
  };

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);

  const handleConfirmImport = async () => {
    if (!selectedRows.length || importing) return;
    setImporting(true);

    const payload = selectedRows.map((r) => ({
      date: r.date,
      amount: r.amount,
      type: r.type,
      category: r.category,
      reference: r.reference || r.rawReference || "Bank Import",
      description: r.description || r.reference || r.category,
    }));

    const res = await request({
      url: "/api/v1/transections/bulk-import",
      method: "POST",
      data: { transactions: payload },
      requiresAuth: true,
    });

    setImporting(false);
    if (res.error) {
      message.error(typeof res.error === "string" ? res.error : "Import failed.");
      return;
    }

    // Save any user-corrected merchant mappings into personal rules (Feature 2.3 synergy!)
    if (rememberEdits) {
      const edits = selectedRows
        .filter((r) => r.editedByUser && r.rawReference && r.reference && r.category)
        .slice(0, 15);
      for (const r of edits) {
        request({
          url: "/api/v1/ai/merchant-rules",
          method: "POST",
          data: {
            rawText: r.rawReference,
            cleanMerchant: r.reference,
            category: r.category,
            type: r.type,
          },
          requiresAuth: true,
        });
      }
    }

    message.success(`Imported ${selectedRows.length} transaction(s)!`);
    onImported?.();
    onClose?.();
  };

  const toggleAllSelected = (checked) => {
    setRows((prev) => prev.map((r) => ({ ...r, selected: checked })));
  };

  const allSelected = rows.length > 0 && selectedRows.length === rows.length;

  return (
    <Modal
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <FilePdfOutlined style={{ color: "#2563eb" }} />
          Import Bank Statement PDF
        </span>
      }
      open={open}
      onCancel={onClose}
      width={940}
      footer={[
        <Button key="cancel" onClick={onClose} disabled={importing}>
          Cancel
        </Button>,
        <Button
          key="import"
          type="primary"
          icon={<CheckCircleOutlined />}
          loading={importing}
          disabled={selectedRows.length === 0}
          onClick={handleConfirmImport}
        >
          Import {selectedRows.length > 0 ? `${selectedRows.length} Selected` : "Selected"}
        </Button>,
      ]}
    >
      <div className="pdf-imp-hero">
        <div className="pdf-imp-hero-top">
          <div className="pdf-imp-banks">
            {SUPPORTED_BANKS.map((b) => (
              <Tag key={b} color="blue" style={{ margin: 0 }}>
                {b}
              </Tag>
            ))}
            <Tag color="green" style={{ margin: 0 }}>
              + ExpensePro AI Fallback
            </Tag>
          </div>
          {pdfQuota && (
            <Tag color="purple" style={{ margin: 0 }}>
              {pdfQuota.remaining}/{pdfQuota.limit} PDF imports left
            </Tag>
          )}
        </div>
        <div className="pdf-imp-note">
          <SafetyCertificateOutlined style={{ color: "#10b981" }} />
          Strictly in-memory processing — your PDF and password are never saved to disk or database.
        </div>
      </div>

      <div className="pdf-imp-controls">
        <div className="pdf-imp-drop">
          <div className="pdf-imp-file-label">
            <FilePdfOutlined style={{ color: "#ef4444", fontSize: 16, flexShrink: 0 }} />
            <span className="pdf-imp-filename">
              {selectedFile ? selectedFile.name : "Choose bank statement PDF (max 6 MB)"}
            </span>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,application/pdf"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
          <Button size="small" icon={<UploadOutlined />} onClick={() => fileRef.current?.click()}>
            {selectedFile ? "Change" : "Browse"}
          </Button>
        </div>

        <Button
          type="primary"
          size="large"
          loading={parsing}
          disabled={!pdfBase64}
          onClick={() => handleParse()}
        >
          {parsing ? "Parsing PDF..." : "Parse Statement"}
        </Button>
      </div>

      {needsPassword && (
        <div className="pdf-imp-pw-box">
          <div style={{ fontWeight: 700, fontSize: "0.84rem", display: "flex", alignItems: "center", gap: 6 }}>
            <LockOutlined style={{ color: "#d97706" }} />
            Password-Protected PDF
          </div>
          <div className="pdf-imp-pw-row">
            <Input.Password
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter statement PDF password (e.g. DOB / Customer ID)"
              onPressEnter={() => handleParse()}
            />
            <Button type="primary" loading={parsing} onClick={() => handleParse()}>
              Unlock &amp; Parse
            </Button>
          </div>
        </div>
      )}

      {errorMsg && (
        <Alert type="warning" showIcon message={errorMsg} style={{ marginBottom: 12 }} />
      )}

      {meta && rows.length > 0 && (
        <>
          <div className="pdf-imp-summary">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              <Tag color="blue">Bank: {meta.bank}</Tag>
              <Tag color={meta.parserMode === "ai" ? "purple" : "green"}>
                {meta.parserMode === "ai" ? "ExpensePro AI Parser" : "Instant Regex Parser"}
              </Tag>
              <Tag>{meta.pageCount} page(s)</Tag>
              <Tag color="success">{meta.stats?.ready || 0} New</Tag>
              {meta.stats?.duplicates > 0 && (
                <Tag color="warning">{meta.stats.duplicates} Likely Duplicate(s)</Tag>
              )}
            </div>
            <Checkbox
              checked={allSelected}
              indeterminate={selectedRows.length > 0 && !allSelected}
              onChange={(e) => toggleAllSelected(e.target.checked)}
            >
              Select all ({selectedRows.length}/{rows.length})
            </Checkbox>
          </div>

          <div style={{ overflowX: "auto" }}>
            <Table
              dataSource={rows}
              rowKey="key"
              size="small"
              pagination={{ pageSize: 10, showSizeChanger: false }}
              scroll={{ x: 760 }}
              rowClassName={(r) => (r.isDuplicate ? "pdf-imp-dup-row" : "")}
              columns={[
                {
                  title: "",
                  dataIndex: "selected",
                  width: 40,
                  render: (val, record) => (
                    <Checkbox
                      checked={val}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRows((prev) =>
                          prev.map((row) =>
                            row.key === record.key ? { ...row, selected: checked } : row
                          )
                        );
                      }}
                    />
                  ),
                },
                { title: "Date", dataIndex: "date", width: 96 },
                {
                  title: "Type",
                  dataIndex: "type",
                  width: 82,
                  render: (t) => (
                    <Tag color={t === "Income" ? "success" : "error"} style={{ margin: 0 }}>
                      {t}
                    </Tag>
                  ),
                },
                {
                  title: "Amount",
                  dataIndex: "amount",
                  width: 105,
                  render: (v) => (
                    <strong>
                      {formatCurrency(v, { currency: preferredCurrency, numberFormat })}
                    </strong>
                  ),
                },
                {
                  title: "Merchant / Reference",
                  dataIndex: "reference",
                  width: 185,
                  render: (val, record) => (
                    <Input
                      size="small"
                      value={val}
                      onChange={(e) => {
                        const next = e.target.value;
                        setRows((prev) =>
                          prev.map((row) =>
                            row.key === record.key
                              ? { ...row, reference: next, editedByUser: true }
                              : row
                          )
                        );
                      }}
                    />
                  ),
                },
                {
                  title: "Category",
                  dataIndex: "category",
                  width: 170,
                  render: (val, record) => (
                    <Select
                      size="small"
                      style={{ width: "100%" }}
                      value={val}
                      onChange={(nextCat) => {
                        setRows((prev) =>
                          prev.map((row) =>
                            row.key === record.key
                              ? { ...row, category: nextCat, editedByUser: true }
                              : row
                          )
                        );
                      }}
                    >
                      {allCategories
                        .filter((c) => !c.type || c.type === "Both" || c.type === record.type)
                        .map((c) => (
                          <Select.Option key={c.name} value={c.name}>
                            {c.name}
                          </Select.Option>
                        ))}
                    </Select>
                  ),
                },
                {
                  title: "Status",
                  key: "status",
                  width: 100,
                  render: (_, r) =>
                    r.isDuplicate ? (
                      <Tag color="warning" style={{ margin: 0 }}>
                        Duplicate
                      </Tag>
                    ) : r.matchSource === "learned" ? (
                      <Tag color="purple" style={{ margin: 0 }}>
                        Learned
                      </Tag>
                    ) : r.matchSource === "dictionary" ? (
                      <Tag color="green" style={{ margin: 0 }}>
                        Instant
                      </Tag>
                    ) : (
                      <Tag style={{ margin: 0 }}>New</Tag>
                    ),
                },
              ]}
              footer={() => (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                    Likely duplicates are unchecked automatically to prevent double entries.
                  </span>
                  <Checkbox
                    checked={rememberEdits}
                    onChange={(e) => setRememberEdits(e.target.checked)}
                  >
                    Remember merchant edits for future imports
                  </Checkbox>
                </div>
              )}
            />
          </div>
        </>
      )}
    </Modal>
  );
};

export default BankStatementImportModal;
