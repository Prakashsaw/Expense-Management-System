import React, { useState, useEffect, useCallback } from "react";
import { Select, DatePicker, Spin } from "antd";
import Layout from "../components/Layout/Layout";
import Analytics from "../components/Analytics";
import ErrorAlert from "../components/common/ErrorAlert";
import { useApiWithMessage } from "../hooks/useApi";

const { RangePicker } = DatePicker;

const FREQUENCY_OPTIONS = [
  { value: "7", label: "Last 1 Week" },
  { value: "30", label: "Last 1 Month" },
  { value: "90", label: "Last 3 Months" },
  { value: "365", label: "Last 1 Year" },
  { value: "custom", label: "Custom Range" },
];

const TYPE_OPTIONS = [
  { value: "all", label: "All Types" },
  { value: "Income", label: "Income Only" },
  { value: "Expense", label: "Expense Only" },
];

const AnalyticsPage = () => {
  const [frequency, setFrequency] = useState("365");
  const [selectedDate, setSelectedDate] = useState([]);
  const [type, setType] = useState("all");
  const [transactions, setTransactions] = useState([]);
  const [error, setError] = useState(null);

  const { request, loading } = useApiWithMessage();

  const fetchTransactions = useCallback(async () => {
    if (frequency === "custom" && (!selectedDate || selectedDate.length < 2)) {
      return;
    }

    setError(null);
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
      setError(result.error);
      return;
    }

    if (result.data?.transactions) {
      setTransactions(result.data.transactions);
    }
  }, [frequency, selectedDate, type, request]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  return (
    <Layout>
      <div className="analytics-page">
        <ErrorAlert error={error} onClose={() => setError(null)} />

        <div className="analytics-page-filters">
          <div className="filter-group">
            <label className="filter-label">Time Period</label>
            <Select
              value={frequency}
              onChange={setFrequency}
              style={{ minWidth: 160 }}
            >
              {FREQUENCY_OPTIONS.map((opt) => (
                <Select.Option key={opt.value} value={opt.value}>
                  {opt.label}
                </Select.Option>
              ))}
            </Select>
          </div>

          {frequency === "custom" && (
            <div className="filter-group">
              <label className="filter-label">Date Range</label>
              <RangePicker
                value={selectedDate}
                onChange={(vals) => setSelectedDate(vals || [])}
              />
            </div>
          )}

          <div className="filter-group">
            <label className="filter-label">Transaction Type</label>
            <Select value={type} onChange={setType} style={{ minWidth: 150 }}>
              {TYPE_OPTIONS.map((opt) => (
                <Select.Option key={opt.value} value={opt.value}>
                  {opt.label}
                </Select.Option>
              ))}
            </Select>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: "64px 0" }}>
            <Spin size="large" tip="Loading analytics..." />
          </div>
        ) : (
          <Analytics allTransection={transactions} />
        )}
      </div>
    </Layout>
  );
};

export default AnalyticsPage;
