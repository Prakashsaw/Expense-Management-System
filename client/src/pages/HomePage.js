import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Form,
  Input,
  message,
  Modal,
  Select,
  Table,
  DatePicker,
  Button,
  Tag,
  Empty,
} from "antd";
import {
  UnorderedListOutlined,
  AreaChartOutlined,
  EditOutlined,
  DeleteOutlined,
  ExportOutlined,
  ExclamationCircleOutlined,
  EditFilled,
  PlusOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  FilterOutlined,
  UploadOutlined,
  FilePdfOutlined,
  ThunderboltOutlined,
  ScanOutlined,
  DownOutlined,
} from "@ant-design/icons";
import Layout from "./../components/Layout/Layout";
import moment from "moment";
import Analytics from "../components/Analytics";
import { useApiWithMessage } from "../hooks/useApi";
import { useCategories } from "../hooks/useCategories";
import ErrorAlert from "../components/common/ErrorAlert";
import AdvancedSearchModal from "../components/common/AdvancedSearchModal";
import AiSmartEntryBar from "../components/common/AiSmartEntryBar";
import ReceiptScannerBar from "../components/common/ReceiptScannerBar";
import "../components/common/AiAssistSwitcher.css";
import { getIconComponent } from "../utils/categoryIcons";
import { useCurrency } from "../contexts/CurrencyContext";
import {
  formatCurrency,
  getActiveCurrencySymbol,
  getFxRateFromInr,
  convertFromInr,
  toInputAmount,
  fromInputAmount,
} from "../utils/formatters";
import { exportTransactionsToPdf } from "../utils/exportPdfReport";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import "./TransactionFormModal.css";

const { RangePicker } = DatePicker;
const { Search } = Input;

const VIEW_TYPES = {
  TABLE: "table",
  ANALYTICS: "analytics",
};

const FREQUENCY_OPTIONS = [
  { value: "7", label: "Last 1 Week" },
  { value: "30", label: "Last 1 Month" },
  { value: "90", label: "Last 3 Months" },
  { value: "365", label: "Last 1 Year" },
  { value: "custom", label: "Custom Range" },
];

const TYPE_OPTIONS = [
  { value: "all", label: "All Types" },
  { value: "Income", label: "Income" },
  { value: "Expense", label: "Expense" },
  { value: "Transfer", label: "Transfer" },
];

// Category Select Component that reacts to transaction type changes
const CategorySelect = ({ allCategories, categoryMap, form, value, onChange }) => {
  const transactionType = Form.useWatch("type", form);

  useEffect(() => {
    if (transactionType && value) {
      const catInfo =
        categoryMap[value] || allCategories.find((cat) => cat.name === value);
      const categoryType = catInfo?.type || null;

      if (
        categoryType &&
        categoryType !== transactionType &&
        categoryType !== "Both"
      ) {
        onChange?.(undefined);
      }
    }
  }, [transactionType, value, categoryMap, allCategories, onChange]);

  if (!transactionType) {
    return (
      <Select
        placeholder="Select transaction type first"
        size="large"
        disabled
        value={value}
        onChange={onChange}
      />
    );
  }

  const filteredCategories = allCategories.filter((cat) => {
    const catInfo = categoryMap[cat.name] || cat;
    const categoryType = catInfo?.type || cat?.type;
    if (!categoryType) return false;
    return categoryType === transactionType || categoryType === "Both";
  });

  return (
    <Select
      placeholder="Select category"
      size="large"
      value={value || undefined}
      onChange={(val) => onChange?.(val || undefined)}
      showSearch
      allowClear
      notFoundContent={
        <div style={{ padding: "12px", textAlign: "center", color: "var(--text-secondary)" }}>
          No categories available for {transactionType}
        </div>
      }
    >
      {filteredCategories.map((category) => {
        const catInfo = categoryMap[category.name] || category;
        const iconName = catInfo?.icon || category?.icon || "FolderOutlined";
        const IconComponent = getIconComponent(iconName);
        const isCustom = catInfo?.isDefault === false || category?.isDefault === false;
        const categoryColor = catInfo?.color || category?.color || "#2563eb";

        return (
          <Select.Option key={category.name} value={category.name}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <IconComponent style={{ color: categoryColor, fontSize: "16px" }} />
              <span>{category.name}</span>
              {isCustom && (
                <Tag
                  color={categoryColor}
                  style={{
                    marginLeft: "auto",
                    fontSize: "10px",
                    padding: "0 4px",
                    height: "18px",
                    lineHeight: "18px",
                  }}
                >
                  Custom
                </Tag>
              )}
            </div>
          </Select.Option>
        );
      })}
    </Select>
  );
};

const HomePage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showModal, setShowModal] = useState(false);
  const [allTransection, setAllTransection] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [frequency, setFrequency] = useState("365");
  const [selectedDate, setSelectedate] = useState([]);
  const [type, setType] = useState("all");
  const [viewData, setViewData] = useState(VIEW_TYPES.TABLE);
  const [editable, setEditable] = useState(null);
  const [transactionError, setTransactionError] = useState(null);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [transactionToDelete, setTransactionToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [advancedSearchVisible, setAdvancedSearchVisible] = useState(false);
  const [isAdvancedSearch, setIsAdvancedSearch] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importPreviewRows, setImportPreviewRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [focusSmartEntry, setFocusSmartEntry] = useState(false);
  const [activeAiTool, setActiveAiTool] = useState(null); // null | "smart" | "receipt"
  const [form] = Form.useForm();

  const { request, loading } = useApiWithMessage();
  const { allCategories, categoryMap } = useCategories();
  const { preferredCurrency, fxRates } = useCurrency();
  const currencySymbol = getActiveCurrencySymbol(preferredCurrency);

  // Load active accounts/wallets for optional transaction tagging
  useEffect(() => {
    let mounted = true;
    request(
      { url: "/api/v1/accounts/all", method: "GET", requiresAuth: true },
      { showSuccess: false, showError: false }
    ).then((res) => {
      if (mounted && res?.data?.status === "success" && Array.isArray(res.data.accounts)) {
        setAccounts(res.data.accounts.filter((a) => !a.isArchived));
      }
    });
    return () => {
      mounted = false;
    };
  }, [request]);

  // Auto-open Add Transaction modal when navigated with ?new=1, ?smartEntry=1, or ?scanReceipt=1
  useEffect(() => {
    const wantsNew = searchParams.get("new") === "1";
    const wantsSmart = searchParams.get("smartEntry") === "1";
    const wantsScan = searchParams.get("scanReceipt") === "1";
    if (wantsNew || wantsSmart || wantsScan) {
      setEditable(null);
      form.resetFields();
      setFocusSmartEntry(wantsSmart);
      setActiveAiTool(wantsSmart ? "smart" : wantsScan ? "receipt" : null);
      setShowModal(true);
      searchParams.delete("new");
      searchParams.delete("smartEntry");
      searchParams.delete("scanReceipt");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, form]);

  // Collapse AI tools cleanly whenever the Add/Edit modal closes
  useEffect(() => {
    if (!showModal) {
      setActiveAiTool(null);
      setFocusSmartEntry(false);
    }
  }, [showModal]);

  // Apply AI Receipt OCR draft directly into Add Transaction form (never auto-saves)
  const handleApplyReceiptDraft = useCallback(
    (draft) => {
      if (!draft) return;
      let displayAmount = draft.total;
      if (
        displayAmount != null &&
        draft.currency &&
        preferredCurrency &&
        draft.currency !== preferredCurrency &&
        fxRates
      ) {
        const fromRate = draft.currency === "INR" ? 1 : Number(fxRates[draft.currency]);
        const toRate = preferredCurrency === "INR" ? 1 : Number(fxRates[preferredCurrency]);
        if (fromRate > 0 && toRate > 0) {
          displayAmount = Math.round((displayAmount / fromRate) * toRate * 100) / 100;
        }
      }

      form.setFieldsValue({
        ...(displayAmount != null ? { amount: displayAmount } : {}),
        type: "Expense",
        date: draft.date ? moment(draft.date, "YYYY-MM-DD") : moment(),
        refrence: draft.merchant || "Scanned Receipt",
        description: draft.description || "Scanned receipt",
      });

      if (draft.category) {
        setTimeout(() => {
          form.setFieldsValue({ category: draft.category });
        }, 0);
      }
    },
    [form, preferredCurrency, fxRates]
  );

  // Apply AI Smart Entry draft preview directly into the Add Transaction form (never auto-saves)
  const handleApplySmartEntryDraft = useCallback(
    (draft) => {
      if (!draft) return;
      let displayAmount = draft.amount;
      if (
        displayAmount != null &&
        draft.currency &&
        preferredCurrency &&
        draft.currency !== preferredCurrency &&
        fxRates
      ) {
        const fromRate = draft.currency === "INR" ? 1 : Number(fxRates[draft.currency]);
        const toRate = preferredCurrency === "INR" ? 1 : Number(fxRates[preferredCurrency]);
        if (fromRate > 0 && toRate > 0) {
          displayAmount = Math.round((displayAmount / fromRate) * toRate * 100) / 100;
        }
      }

      form.setFieldsValue({
        ...(displayAmount != null ? { amount: displayAmount } : {}),
        type: draft.type || "Expense",
        date: draft.date ? moment(draft.date, "YYYY-MM-DD") : moment(),
        refrence: draft.reference || draft.category || "Smart Entry",
        description: draft.description || "",
      });

      // Set category on next tick so CategorySelect sees updated transaction type first
      if (draft.category) {
        setTimeout(() => {
          form.setFieldsValue({ category: draft.category });
        }, 0);
      }
    },
    [form, preferredCurrency, fxRates]
  );

  const getAllTransactions = useCallback(async () => {
    if (frequency === "custom" && (!selectedDate || selectedDate.length < 2)) {
      return;
    }

    setTransactionError(null);
    const result = await request(
      {
        url: "/api/v1/transections/get-transection",
        method: "POST",
        data: {
          frequency,
          selectedDate:
            frequency === "custom" && selectedDate?.length === 2
              ? [
                  selectedDate[0].format("YYYY-MM-DD"),
                  selectedDate[1].format("YYYY-MM-DD"),
                ]
              : [],
          type,
        },
        requiresAuth: true,
      },
      { showSuccess: false, showError: false }
    );

    if (result.error) {
      setTransactionError(result.error);
      return;
    }

    if (result.data?.transactions) {
      setAllTransection(result.data.transactions);
    }
  }, [frequency, selectedDate, type, request]);

  useEffect(() => {
    setIsAdvancedSearch(false);
    getAllTransactions();
  }, [frequency, selectedDate, type, getAllTransactions]);

  // Non-destructive live search derived from fetched dataset
  const displayedTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return allTransection;

    return allTransection.filter((tx) => {
      const fields = [
        tx.category,
        tx.type,
        tx.refrence,
        tx.description,
        tx.amount?.toString(),
        moment(tx.date).format("YYYY-MM-DD"),
      ];
      return fields.some((field) => field?.toString().toLowerCase().includes(query));
    });
  }, [allTransection, searchQuery]);

  // Summary strip stats for currently displayed transactions
  const filteredSummary = useMemo(() => {
    const income = displayedTransactions
      .filter((t) => t.type === "Income")
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    const expense = displayedTransactions
      .filter((t) => t.type === "Expense")
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    return {
      count: displayedTransactions.length,
      income,
      expense,
      net: income - expense,
    };
  }, [displayedTransactions]);

  const deleteTransaction = useCallback(
    async (record) => {
      const result = await request(
        {
          url: `/api/v1/transections/delete-transection/${record.transactionId}`,
          method: "POST",
          data: {},
          requiresAuth: true,
        },
        {
          successMessage: "Transaction deleted successfully",
          errorMessage: "Unable to delete transaction",
        }
      );

      if (!result.error) {
        getAllTransactions();
      }
    },
    [request, getAllTransactions]
  );

  const handleDelete = useCallback((record) => {
    setTransactionToDelete(record);
    setDeleteModalVisible(true);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!transactionToDelete) return;
    setDeleting(true);
    await deleteTransaction(transactionToDelete);
    setDeleting(false);
    setDeleteModalVisible(false);
    setTransactionToDelete(null);
  }, [transactionToDelete, deleteTransaction]);

  const cancelDelete = useCallback(() => {
    setDeleteModalVisible(false);
    setTransactionToDelete(null);
  }, []);

  const columns = useMemo(
    () => [
      {
        title: "#",
        dataIndex: "sno",
        key: "sno",
        width: 56,
        render: (_, __, index) => index + 1,
      },
      {
        title: "Date",
        dataIndex: "date",
        key: "date",
        sorter: (a, b) => new Date(a.date) - new Date(b.date),
        defaultSortOrder: "descend",
        render: (text) => (
          <span style={{ whiteSpace: "nowrap", fontWeight: 500 }}>
            {moment(text).format("YYYY-MM-DD")}
          </span>
        ),
      },
      {
        title: `Amount (${currencySymbol})`,
        dataIndex: "amount",
        key: "amount",
        sorter: (a, b) => (Number(a.amount) || 0) - (Number(b.amount) || 0),
        render: (amount, record) => {
          const isTransfer = record.type === "Transfer" || record.isTransfer;
          const isIncome = record.type === "Income";
          return (
            <span
              style={{
                fontWeight: 700,
                color: isTransfer ? "#2563eb" : isIncome ? "#10b981" : "#ef4444",
                whiteSpace: "nowrap",
              }}
            >
              {isTransfer ? "⇄ " : isIncome ? "+" : "-"}
              {formatCurrency(amount)}
            </span>
          );
        },
      },
      {
        title: "Type",
        dataIndex: "type",
        key: "type",
        sorter: (a, b) => (a.type || "").localeCompare(b.type || ""),
        render: (txType) => (
          <Tag
            color={txType === "Income" ? "success" : txType === "Transfer" ? "processing" : "error"}
            style={{ borderRadius: "999px", fontWeight: 600, padding: "2px 10px" }}
          >
            {txType}
          </Tag>
        ),
      },
      {
        title: "Category",
        dataIndex: "category",
        key: "category",
        sorter: (a, b) => (a.category || "").localeCompare(b.category || ""),
        render: (category) => {
          const catInfo = categoryMap[category];
          const IconComp = getIconComponent(catInfo?.icon);
          const color = catInfo?.color || "#2563eb";
          return (
            <span className="tx-category-pill">
              <IconComp style={{ color, fontSize: 14 }} />
              <span>{category}</span>
            </span>
          );
        },
      },
      {
        title: "Reference",
        dataIndex: "refrence",
        key: "refrence",
        width: 180,
        ellipsis: true,
      },
      {
        title: "Actions",
        key: "actions",
        width: 108,
        render: (_, record) => {
          const isTransfer = record.type === "Transfer" || record.isTransfer;
          return (
            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              {!isTransfer && (
                <Button
                  type="text"
                  icon={<EditOutlined style={{ color: "var(--secondary-color)" }} />}
                  aria-label="Edit transaction"
                  onClick={() => {
                    setEditable(record);
                    setShowModal(true);
                  }}
                />
              )}
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label={isTransfer ? "Delete transfer" : "Delete transaction"}
                onClick={() => handleDelete(record)}
              />
            </div>
          );
        },
      },
    ],
    [categoryMap, handleDelete, currencySymbol]
  );

  useEffect(() => {
    if (showModal && editable) {
      form.setFieldsValue({
        ...editable,
        amount: toInputAmount(editable.amount, preferredCurrency, fxRates),
        date: editable.date ? moment(editable.date) : null,
      });
    } else if (showModal && !editable) {
      form.resetFields();
      const defaultAcc = accounts.find((a) => a.isDefault);
      form.setFieldsValue({
        date: moment(),
        ...(defaultAcc ? { accountId: defaultAcc.accountId } : {}),
      });
    }
  }, [editable, showModal, form, preferredCurrency, fxRates, accounts]);

  const handleSubmit = useCallback(
    async (values) => {
      const isEdit = !!editable;
      const url = isEdit
        ? `/api/v1/transections/edit-transection/${editable.transactionId}`
        : "/api/v1/transections/add-transection";

      const enteredAmount = Number(values.amount);
      const formattedValues = {
        ...values,
        amount: fromInputAmount(enteredAmount, preferredCurrency, fxRates),
        currency: preferredCurrency,
        originalAmount: enteredAmount,
        fxRateAtTx: getFxRateFromInr(preferredCurrency, fxRates),
        date: values.date ? moment(values.date).format("YYYY-MM-DD") : values.date,
      };

      const result = await request(
        {
          url,
          method: "POST",
          data: formattedValues,
          requiresAuth: true,
        },
        {
          successMessage: `Transaction ${isEdit ? "updated" : "added"} successfully`,
          errorMessage: "Please fill all fields correctly",
        }
      );

      if (!result.error) {
        setShowModal(false);
        setEditable(null);
        form.resetFields();
        getAllTransactions();
      }
    },
    [editable, request, form, getAllTransactions, preferredCurrency, fxRates]
  );

  const handleAdvancedSearch = useCallback(
    async (searchCriteria) => {
      setSearchLoading(true);
      setIsAdvancedSearch(true);
      setTransactionError(null);

      try {
        const result = await request(
          {
            url: "/api/v1/transections/advanced-search",
            method: "POST",
            data: searchCriteria,
            requiresAuth: true,
          },
          { showSuccess: false, showError: true }
        );

        setSearchLoading(false);

        if (result.error) {
          setTransactionError(result.error);
          return;
        }

        if (result.data?.transactions) {
          setAllTransection(result.data.transactions);
          setSearchQuery("");
          setAdvancedSearchVisible(false);
          message.success(
            `Found ${result.data.transactions.length} transaction(s)`
          );
        }
      } catch (err) {
        setSearchLoading(false);
        setTransactionError("Failed to perform advanced search");
      }
    },
    [request]
  );

  const exportToExcel = useCallback(() => {
    setTransactionError(null);
    if (displayedTransactions.length === 0) {
      setTransactionError("No data available to export.");
      message.warning("No transactions to export");
      return;
    }

    try {
      const amountCol = `Amount (${preferredCurrency})`;
      const exportData = displayedTransactions.map((transaction, index) => ({
        "S.No": index + 1,
        "Date (yyyy-mm-dd)": moment(transaction.date).format("YYYY-MM-DD"),
        [amountCol]: Number(convertFromInr(transaction.amount, preferredCurrency, fxRates).toFixed(preferredCurrency === "JPY" ? 0 : 2)),
        Type: transaction.type,
        Category: transaction.category,
        Reference: transaction.refrence,
        Description: transaction.description || "",
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Transactions");

      const excelBuffer = XLSX.write(workbook, {
        bookType: "xlsx",
        type: "array",
      });
      const data = new Blob([excelBuffer], {
        type: "application/octet-stream",
      });

      const currentDate = moment().format("DD-MM-YYYY");
      saveAs(data, `Transactions(${currentDate}).xlsx`);
      message.success("Excel file downloaded successfully");
    } catch {
      setTransactionError("Failed to export data");
      message.error("Failed to export data");
    }
  }, [displayedTransactions, preferredCurrency, fxRates]);

  const handleExportPdf = useCallback(() => {
    if (displayedTransactions.length === 0) {
      message.warning("No transactions to export");
      return;
    }
    let user = {};
    try {
      user = JSON.parse(localStorage.getItem("user")) || {};
    } catch {
      user = {};
    }
    const ok = exportTransactionsToPdf(displayedTransactions, user);
    if (!ok) {
      message.error("Popup blocked — please allow popups to generate the PDF report.");
    }
  }, [displayedTransactions]);

  const handleImportFile = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const workbook = XLSX.read(evt.target.result, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        const normalized = rawRows
          .map((row) => {
            const get = (...keys) => {
              for (const k of Object.keys(row)) {
                const lower = k.toLowerCase().trim();
                if (keys.some((target) => lower.includes(target))) return row[k];
              }
              return "";
            };
            return {
              date: get("date"),
              amount: get("amount"),
              type: get("type"),
              category: get("category"),
              reference: get("ref"),
              description: get("desc") || get("note"),
            };
          })
          .filter((r) => r.amount && r.type && r.category && r.date);
        setImportPreviewRows(normalized);
        if (normalized.length === 0) {
          message.warning("No valid rows found. Include columns: date, amount, type, category.");
        }
      } catch {
        message.error("Could not parse file. Please upload a valid CSV or Excel file.");
      }
    };
    reader.readAsArrayBuffer(file);
  }, []);

  const confirmBulkImport = useCallback(async () => {
    if (!importPreviewRows.length) return;
    setImporting(true);
    const result = await request(
      {
        url: "/api/v1/transections/bulk-import",
        method: "POST",
        data: { transactions: importPreviewRows },
        requiresAuth: true,
      },
      { showSuccess: true, showError: true }
    );
    setImporting(false);
    if (!result.error) {
      setImportModalVisible(false);
      setImportPreviewRows([]);
      getAllTransactions();
    }
  }, [importPreviewRows, request, getAllTransactions]);

  return (
    <Layout>
      <div className="transaction-page">
        <ErrorAlert
          error={transactionError}
          onClose={() => setTransactionError(null)}
        />

        {/* Inline Summary Strip */}
        <div className="tx-summary-strip">
          <div className="tx-summary-item">
            <span className="tx-summary-label">Showing</span>
            <span className="tx-summary-value">{filteredSummary.count}</span>
          </div>
          <div className="tx-summary-item">
            <span className="tx-summary-label">Income</span>
            <span className="tx-summary-value positive">
              {formatCurrency(filteredSummary.income)}
            </span>
          </div>
          <div className="tx-summary-item">
            <span className="tx-summary-label">Expense</span>
            <span className="tx-summary-value negative">
              {formatCurrency(filteredSummary.expense)}
            </span>
          </div>
          <div className="tx-summary-item">
            <span className="tx-summary-label">Net Balance</span>
            <span
              className={`tx-summary-value ${
                filteredSummary.net >= 0 ? "positive" : "negative"
              }`}
            >
              {formatCurrency(filteredSummary.net)}
            </span>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="filters">
          <div>
            <h6>Period</h6>
            <Select
              value={frequency}
              onChange={setFrequency}
              style={{ minWidth: 145 }}
            >
              {FREQUENCY_OPTIONS.map((option) => (
                <Select.Option key={option.value} value={option.value}>
                  {option.label}
                </Select.Option>
              ))}
            </Select>
            {frequency === "custom" && (
              <RangePicker
                value={selectedDate}
                onChange={(values) => setSelectedate(values || [])}
              />
            )}
          </div>

          <div className="filter-tab">
            <h6>Type</h6>
            <Select value={type} onChange={setType} style={{ minWidth: 130 }}>
              {TYPE_OPTIONS.map((option) => (
                <Select.Option key={option.value} value={option.value}>
                  {option.label}
                </Select.Option>
              ))}
            </Select>
          </div>

          <div className="switch-icons" role="group" aria-label="Switch view">
            <UnorderedListOutlined
              className={`mx-2 ${
                viewData === VIEW_TYPES.TABLE ? "active-icon" : "inactive-icon"
              }`}
              title="Table View"
              onClick={() => setViewData(VIEW_TYPES.TABLE)}
            />
            <AreaChartOutlined
              className={`mx-2 ${
                viewData === VIEW_TYPES.ANALYTICS ? "active-icon" : "inactive-icon"
              }`}
              title="Analytics View"
              onClick={() => setViewData(VIEW_TYPES.ANALYTICS)}
            />
          </div>

          <div className="search-bar">
            <Search
              placeholder="Search category, ref, amount..."
              allowClear
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onSearch={(val) => setSearchQuery(val)}
              style={{ flex: 1, minWidth: 180 }}
            />
            <Button
              type="default"
              icon={<FilterOutlined />}
              onClick={() => setAdvancedSearchVisible(true)}
              className="advanced-search-btn"
              title="Advanced Search"
            >
              Advanced
            </Button>
          </div>

          <div className="tx-filter-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditable(null);
                form.resetFields();
                setShowModal(true);
              }}
            >
              <PlusOutlined /> Add New
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setImportPreviewRows([]);
                setImportModalVisible(true);
              }}
              title="Import CSV or Excel"
            >
              <UploadOutlined /> Import
            </button>
            <button
              type="button"
              className="btn btn-secondary trasctn-exprt-btn"
              onClick={exportToExcel}
              title="Export to Excel"
            >
              <ExportOutlined /> Excel
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExportPdf}
              title="Export printable PDF report"
            >
              <FilePdfOutlined /> PDF
            </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="content">
          {isAdvancedSearch && (
            <div className="tx-advanced-banner">
              <span>
                <FilterOutlined style={{ marginRight: 8, color: "var(--primary-color)" }} />
                Advanced search results ({displayedTransactions.length} transaction
                {displayedTransactions.length !== 1 ? "s" : ""})
              </span>
              <Button
                type="link"
                onClick={() => {
                  setIsAdvancedSearch(false);
                  setSearchQuery("");
                  getAllTransactions();
                }}
                style={{ padding: 0, height: "auto" }}
              >
                Clear Search
              </Button>
            </div>
          )}

          {viewData === VIEW_TYPES.TABLE ? (
            <Table
              columns={columns}
              dataSource={displayedTransactions}
              loading={loading}
              scroll={{ x: "max-content" }}
              locale={{
                emptyText: (
                  <Empty description="No matching transactions found">
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => {
                        setEditable(null);
                        setShowModal(true);
                      }}
                    >
                      Add Transaction
                    </Button>
                  </Empty>
                ),
              }}
              pagination={{
                pageSize: 10,
                responsive: true,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} transactions`,
              }}
              rowKey="transactionId"
              className="modern-table"
            />
          ) : (
            <Analytics allTransection={displayedTransactions} />
          )}
        </div>

        {/* Add / Edit Modal */}
        {/* Add / Edit Transaction Modal (Nordic Trust — matches Create Group & Create Goal) */}
        <Modal
          title={
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              {editable ? (
                <EditFilled style={{ color: "var(--primary-color)" }} />
              ) : (
                <PlusOutlined style={{ color: "var(--primary-color)" }} />
              )}
              {editable ? "Edit Transaction" : "Add Transaction"}
            </span>
          }
          open={showModal}
          style={{ top: 20 }}
          onCancel={() => {
            setShowModal(false);
            setEditable(null);
            form.resetFields();
          }}
          destroyOnClose
          width={560}
          footer={[
            <Button
              key="cancel"
              onClick={() => {
                setShowModal(false);
                setEditable(null);
                form.resetFields();
              }}
            >
              Cancel
            </Button>,
            <Button
              key="submit"
              type="primary"
              loading={loading}
              onClick={() => form.submit()}
            >
              {loading
                ? "Saving..."
                : editable
                ? "Update Transaction"
                : "Add Transaction"}
            </Button>,
          ]}
        >
          <Form form={form} layout="vertical" onFinish={handleSubmit}>
            {!editable && (
              <div className="ai-assist-wrap">
                <div className="ai-assist-bar">
                  <button
                    type="button"
                    className={`ai-assist-trigger smart ${activeAiTool === "smart" ? "active" : ""}`}
                    onClick={() =>
                      setActiveAiTool((prev) => (prev === "smart" ? null : "smart"))
                    }
                    aria-expanded={activeAiTool === "smart"}
                  >
                    <span className="ai-assist-left">
                      <span className="ai-assist-icon">
                        <ThunderboltOutlined />
                      </span>
                      <span className="ai-assist-copy">
                        <span className="ai-assist-label">AI Smart Entry</span>
                        <span className="ai-assist-sub">Text or Voice</span>
                      </span>
                    </span>
                    <DownOutlined className="ai-assist-chevron" />
                  </button>

                  <button
                    type="button"
                    className={`ai-assist-trigger receipt ${activeAiTool === "receipt" ? "active" : ""}`}
                    onClick={() =>
                      setActiveAiTool((prev) => (prev === "receipt" ? null : "receipt"))
                    }
                    aria-expanded={activeAiTool === "receipt"}
                  >
                    <span className="ai-assist-left">
                      <span className="ai-assist-icon">
                        <ScanOutlined />
                      </span>
                      <span className="ai-assist-copy">
                        <span className="ai-assist-label">Receipt Scanner</span>
                        <span className="ai-assist-sub">Snap or Upload</span>
                      </span>
                    </span>
                    <DownOutlined className="ai-assist-chevron" />
                  </button>
                </div>

                {activeAiTool === "smart" && (
                  <div className="ai-assist-panel">
                    <AiSmartEntryBar
                      categories={allCategories}
                      onApplyDraft={handleApplySmartEntryDraft}
                      autoFocus={focusSmartEntry || activeAiTool === "smart"}
                      isOpen={showModal && activeAiTool === "smart"}
                    />
                  </div>
                )}

                {activeAiTool === "receipt" && (
                  <div className="ai-assist-panel">
                    <ReceiptScannerBar
                      categories={allCategories}
                      onApplyDraft={handleApplyReceiptDraft}
                      isOpen={showModal && activeAiTool === "receipt"}
                    />
                  </div>
                )}
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <Form.Item
                label={`Amount (${currencySymbol})`}
                name="amount"
                extra={
                  preferredCurrency !== "INR"
                    ? `Entered in ${preferredCurrency} • saved safely to INR ledger`
                    : undefined
                }
                rules={[{ required: true, message: "Please enter amount!" }]}
              >
                <Input
                  type="number"
                  min={0.01}
                  step="any"
                  size="large"
                  prefix={currencySymbol}
                  placeholder="Enter amount"
                />
              </Form.Item>

              <Form.Item
                label="Type"
                name="type"
                rules={[{ required: true, message: "Please select type!" }]}
              >
                <Select
                  size="large"
                  placeholder="Select transaction type"
                  onChange={() => form.setFieldsValue({ category: undefined })}
                >
                  <Select.Option value="Income">
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <ArrowUpOutlined style={{ color: "#10b981" }} />
                      <span style={{ fontWeight: 600, color: "#10b981" }}>Income</span>
                    </div>
                  </Select.Option>
                  <Select.Option value="Expense">
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <ArrowDownOutlined style={{ color: "#ef4444" }} />
                      <span style={{ fontWeight: 600, color: "#ef4444" }}>Expense</span>
                    </div>
                  </Select.Option>
                </Select>
              </Form.Item>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              <Form.Item
                label="Category"
                name="category"
                rules={[
                  {
                    required: true,
                    validator: (_, value) =>
                      !value
                        ? Promise.reject(new Error("Please select category!"))
                        : Promise.resolve(),
                  },
                ]}
                dependencies={["type"]}
              >
                <CategorySelect
                  allCategories={allCategories}
                  categoryMap={categoryMap}
                  form={form}
                />
              </Form.Item>

              <Form.Item
                label="Date"
                name="date"
                rules={[{ required: true, message: "Please select date!" }]}
              >
                <DatePicker
                  format="YYYY-MM-DD"
                  size="large"
                  placeholder="Select date"
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </div>

            {accounts.length > 0 && (
              <Form.Item
                label="Account / Wallet (Optional)"
                name="accountId"
              >
                <Select
                  size="large"
                  allowClear
                  placeholder="Link to Bank, Cash, Credit Card, or Wallet"
                >
                  {accounts.map((acc) => (
                    <Select.Option key={acc.accountId} value={acc.accountId}>
                      {acc.name}
                      {acc.last4 ? ` (•••• ${acc.last4})` : ""}
                      {acc.isDefault ? " — Default" : ""}
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
            )}

            <Form.Item
              label="Reference"
              name="refrence"
              rules={[{ required: true, message: "Please enter reference!" }]}
            >
              <Input
                type="text"
                size="large"
                placeholder="Enter reference number or merchant name"
              />
            </Form.Item>

            <Form.Item
              label="Description"
              name="description"
              rules={[{ required: true, message: "Please enter description!" }]}
              style={{ marginBottom: 0 }}
            >
              <Input.TextArea
                rows={3}
                placeholder="Enter transaction description..."
              />
            </Form.Item>
          </Form>
        </Modal>

        {/* Dark-Mode Safe Delete Confirmation Modal */}
        <Modal
          title={
            <span
              style={{
                color: "#ef4444",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <ExclamationCircleOutlined />
              Delete Transaction
            </span>
          }
          open={deleteModalVisible}
          onCancel={cancelDelete}
          footer={[
            <Button key="cancel" onClick={cancelDelete} disabled={deleting}>
              Cancel
            </Button>,
            <Button
              key="delete"
              type="primary"
              danger
              icon={<DeleteOutlined />}
              onClick={confirmDelete}
              loading={deleting}
            >
              {deleting ? "Deleting..." : "Delete Transaction"}
            </Button>,
          ]}
          width={520}
          className="delete-transaction-modal"
          closable={!deleting}
          maskClosable={!deleting}
        >
          {transactionToDelete && (
            <div className="tx-delete-body">
              <div className="tx-delete-warning">
                <p className="tx-delete-warning-title">
                  <ExclamationCircleOutlined /> Warning: This action cannot be undone
                </p>
                <p className="tx-delete-warning-text">
                  You are about to permanently delete this transaction.
                </p>
              </div>

              <div className="tx-delete-details">
                <div className="tx-delete-row">
                  <span>Amount:</span>
                  <strong
                    style={{
                      fontSize: "1.1rem",
                      color:
                        transactionToDelete.type === "Income"
                          ? "#10b981"
                          : "#ef4444",
                    }}
                  >
                    {formatCurrency(transactionToDelete.amount)}
                  </strong>
                </div>
                <div className="tx-delete-row">
                  <span>Type:</span>
                  <Tag color={transactionToDelete.type === "Income" ? "success" : "error"}>
                    {transactionToDelete.type}
                  </Tag>
                </div>
                <div className="tx-delete-row">
                  <span>Category:</span>
                  <strong>{transactionToDelete.category}</strong>
                </div>
                <div className="tx-delete-row">
                  <span>Date:</span>
                  <strong>
                    {moment(transactionToDelete.date).format("DD MMM YYYY")}
                  </strong>
                </div>
                {transactionToDelete.refrence && (
                  <div className="tx-delete-row">
                    <span>Reference:</span>
                    <strong>{transactionToDelete.refrence}</strong>
                  </div>
                )}
              </div>
            </div>
          )}
        </Modal>

        <AdvancedSearchModal
          visible={advancedSearchVisible}
          onCancel={() => setAdvancedSearchVisible(false)}
          onSearch={handleAdvancedSearch}
          allCategories={allCategories}
          loading={searchLoading}
        />

        {/* CSV / Excel Bulk Import Modal */}
        <Modal
          title="Import Transactions (CSV / Excel)"
          open={importModalVisible}
          onCancel={() => {
            setImportModalVisible(false);
            setImportPreviewRows([]);
          }}
          footer={[
            <Button
              key="cancel"
              onClick={() => {
                setImportModalVisible(false);
                setImportPreviewRows([]);
              }}
            >
              Cancel
            </Button>,
            <Button
              key="import"
              type="primary"
              loading={importing}
              disabled={importPreviewRows.length === 0}
              onClick={confirmBulkImport}
            >
              Import {importPreviewRows.length > 0 ? `${importPreviewRows.length} Row(s)` : ""}
            </Button>,
          ]}
          width={680}
        >
          <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>
            Upload a <code>.csv</code> or <code>.xlsx</code> file containing columns:{" "}
            <strong>date, amount, type (Income/Expense), category</strong> (optional:{" "}
            <em>reference, description</em>).
          </p>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleImportFile}
            style={{ marginBottom: 16 }}
          />
          {importPreviewRows.length > 0 && (
            <Table
              dataSource={importPreviewRows.slice(0, 5)}
              rowKey={(_, i) => i}
              pagination={false}
              size="small"
              columns={[
                { title: "Date", dataIndex: "date" },
                { title: "Amount", dataIndex: "amount" },
                { title: "Type", dataIndex: "type" },
                { title: "Category", dataIndex: "category" },
                { title: "Reference", dataIndex: "reference" },
              ]}
              footer={() =>
                importPreviewRows.length > 5
                  ? `Showing first 5 of ${importPreviewRows.length} valid rows`
                  : `${importPreviewRows.length} valid row(s) ready to import`
              }
            />
          )}
        </Modal>
      </div>
    </Layout>
  );
};

export default HomePage;
