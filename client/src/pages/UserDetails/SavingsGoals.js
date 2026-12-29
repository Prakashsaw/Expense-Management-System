import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  DatePicker,
  Select,
  Progress,
  Tag,
  Empty,
  Spin,
  Popconfirm,
} from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  TrophyOutlined,
  CalendarOutlined,
  RiseOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import moment from "moment";
import Layout from "../../components/Layout/Layout";
import { useApiWithMessage } from "../../hooks/useApi";
import { useCurrency } from "../../contexts/CurrencyContext";
import {
  formatCurrency,
  getActiveCurrencySymbol,
  toInputAmount,
  fromInputAmount,
  safePercent,
} from "../../utils/formatters";
import "./SavingsGoals.css";

const GOAL_CATEGORIES = [
  "Emergency Fund",
  "Vacation / Travel",
  "Gadget / Tech",
  "Education",
  "Home / Rent",
  "Vehicle",
  "Wedding / Event",
  "Investment",
  "General",
];

const SavingsGoals = () => {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [contributeGoal, setContributeGoal] = useState(null);
  const [form] = Form.useForm();
  const [contributeForm] = Form.useForm();
  const { request } = useApiWithMessage();
  const { preferredCurrency, fxRates } = useCurrency();
  const currencySymbol = getActiveCurrencySymbol(preferredCurrency);

  const fetchGoals = useCallback(async () => {
    setLoading(true);
    const res = await request(
      { url: "/api/v1/goals/all", method: "GET", requiresAuth: true },
      { showSuccess: false, showError: true }
    );
    setLoading(false);
    if (res.data?.goals) {
      setGoals(res.data.goals);
    }
  }, [request]);

  useEffect(() => {
    fetchGoals();
  }, [fetchGoals]);

  const stats = useMemo(() => {
    const totalTarget = goals.reduce((s, g) => s + (Number(g.targetAmount) || 0), 0);
    const totalSaved = goals.reduce((s, g) => s + (Number(g.currentAmount) || 0), 0);
    const completed = goals.filter((g) => g.isCompleted).length;
    return {
      totalTarget,
      totalSaved,
      completed,
      overallPercent: safePercent(totalSaved, totalTarget, 1),
    };
  }, [goals]);

  const openCreateModal = () => {
    setEditingGoal(null);
    form.resetFields();
    form.setFieldsValue({ category: "General", currentAmount: 0 });
    setModalVisible(true);
  };

  const openEditModal = (goal) => {
    setEditingGoal(goal);
    form.setFieldsValue({
      goalName: goal.goalName,
      targetAmount: toInputAmount(goal.targetAmount, preferredCurrency, fxRates),
      currentAmount: toInputAmount(goal.currentAmount, preferredCurrency, fxRates),
      category: goal.category,
      deadline: goal.deadline ? moment(goal.deadline) : null,
      notes: goal.notes,
    });
    setModalVisible(true);
  };

  const handleSaveGoal = async (values) => {
    const payload = {
      ...values,
      targetAmount: fromInputAmount(values.targetAmount, preferredCurrency, fxRates),
      currentAmount: fromInputAmount(values.currentAmount || 0, preferredCurrency, fxRates),
      deadline: values.deadline ? values.deadline.format("YYYY-MM-DD") : null,
    };
    const isEdit = Boolean(editingGoal);
    const res = await request(
      {
        url: isEdit ? `/api/v1/goals/${editingGoal.goalId}` : "/api/v1/goals/create",
        method: isEdit ? "PUT" : "POST",
        data: payload,
        requiresAuth: true,
      },
      {
        successMessage: isEdit ? "Savings goal updated!" : "Savings goal created!",
        showError: true,
      }
    );
    if (!res.error) {
      setModalVisible(false);
      setEditingGoal(null);
      form.resetFields();
      fetchGoals();
    }
  };

  const handleContribute = async (values) => {
    if (!contributeGoal) return;
    const res = await request(
      {
        url: `/api/v1/goals/${contributeGoal.goalId}/contribute`,
        method: "POST",
        data: { amount: fromInputAmount(values.amount, preferredCurrency, fxRates) },
        requiresAuth: true,
      },
      {
        successMessage: "Contribution added!",
        showError: true,
      }
    );
    if (!res.error) {
      setContributeGoal(null);
      contributeForm.resetFields();
      fetchGoals();
    }
  };

  const handleDelete = async (goalId) => {
    const res = await request(
      { url: `/api/v1/goals/${goalId}`, method: "DELETE", requiresAuth: true },
      { successMessage: "Savings goal deleted.", showError: true }
    );
    if (!res.error) {
      fetchGoals();
    }
  };

  return (
    <Layout>
      <div className="goals-page">
        <div className="goals-summary-grid">
          <div className="goal-kpi-card hero">
            <span className="goal-kpi-label">Total Saved</span>
            <span className="goal-kpi-value">{formatCurrency(stats.totalSaved)}</span>
            <span className="goal-kpi-sub">
              {stats.overallPercent}% of {formatCurrency(stats.totalTarget)} target
            </span>
          </div>
          <div className="goal-kpi-card">
            <span className="goal-kpi-label">Active Goals</span>
            <span className="goal-kpi-value">{goals.length}</span>
            <span className="goal-kpi-sub">{stats.completed} completed</span>
          </div>
          <div className="goal-kpi-card">
            <span className="goal-kpi-label">Remaining to Save</span>
            <span className="goal-kpi-value">
              {formatCurrency(Math.max(0, stats.totalTarget - stats.totalSaved))}
            </span>
            <span className="goal-kpi-sub">Across all active goals</span>
          </div>
        </div>

        <div className="goals-panel">
          <div className="goals-panel-header">
            <div>
              <h2>Your Savings Goals</h2>
              <p>Track milestones and allocate money toward your financial targets.</p>
            </div>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              size="large"
              onClick={openCreateModal}
              className="goals-add-btn"
            >
              New Goal
            </Button>
          </div>

          {loading ? (
            <div style={{ textAlign: "center", padding: "60px 0" }}>
              <Spin size="large" tip="Loading goals..." />
            </div>
          ) : goals.length === 0 ? (
            <Empty description="No savings goals yet. Create your first target!">
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
                Create Goal
              </Button>
            </Empty>
          ) : (
            <div className="goals-grid">
              {goals.map((goal) => {
                const pct = safePercent(goal.currentAmount, goal.targetAmount, 0);
                const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
                return (
                  <div
                    key={goal.goalId}
                    className={`goal-card ${goal.isCompleted ? "completed" : ""}`}
                  >
                    <div className="goal-card-top">
                      <div>
                        <Tag color={goal.isCompleted ? "success" : "purple"}>
                          {goal.category}
                        </Tag>
                        <h3 className="goal-card-title">
                          {goal.isCompleted && (
                            <CheckCircleOutlined style={{ color: "#10b981", marginRight: 6 }} />
                          )}
                          {goal.goalName}
                        </h3>
                      </div>
                      <TrophyOutlined
                        style={{
                          fontSize: 22,
                          color: goal.isCompleted ? "#10b981" : "#2563eb",
                        }}
                      />
                    </div>

                    <div className="goal-amounts">
                      <strong>{formatCurrency(goal.currentAmount)}</strong>
                      <span>of {formatCurrency(goal.targetAmount)}</span>
                    </div>

                    <Progress
                      percent={pct}
                      strokeColor={goal.isCompleted ? "#10b981" : "#2563eb"}
                      size="small"
                    />

                    <div className="goal-meta-row">
                      <span>
                        {goal.isCompleted
                          ? "Target reached!"
                          : `${formatCurrency(remaining)} remaining`}
                      </span>
                      {goal.deadline && (
                        <span>
                          <CalendarOutlined style={{ marginRight: 4 }} />
                          {moment(goal.deadline).format("DD MMM YYYY")}
                        </span>
                      )}
                    </div>

                    {goal.notes && <p className="goal-notes">{goal.notes}</p>}

                    <div className="goal-card-actions">
                      <Button
                        type="primary"
                        size="small"
                        icon={<RiseOutlined />}
                        onClick={() => {
                          setContributeGoal(goal);
                          contributeForm.resetFields();
                        }}
                      >
                        Add Funds
                      </Button>
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => openEditModal(goal)}
                      >
                        Edit
                      </Button>
                      <Popconfirm
                        title="Delete this savings goal?"
                        onConfirm={() => handleDelete(goal.goalId)}
                        okText="Delete"
                        okButtonProps={{ danger: true }}
                      >
                        <Button size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Create / Edit Goal Modal */}
        <Modal
          title={editingGoal ? "Edit Savings Goal" : "Create Savings Goal"}
          open={modalVisible}
          onCancel={() => {
            setModalVisible(false);
            setEditingGoal(null);
            form.resetFields();
          }}
          footer={null}
          destroyOnClose
        >
          <Form form={form} layout="vertical" onFinish={handleSaveGoal}>
            <Form.Item
              label="Goal Name"
              name="goalName"
              rules={[{ required: true, message: "Please enter a goal name." }]}
            >
              <Input placeholder="e.g., Vacation Fund, Emergency Savings" />
            </Form.Item>
            <div className="goals-form-row">
              <Form.Item
                label={`Target Amount (${currencySymbol})`}
                name="targetAmount"
                extra={
                  preferredCurrency !== "INR"
                    ? `Entered in ${preferredCurrency} • saved to INR ledger`
                    : undefined
                }
                rules={[{ required: true, message: "Enter target amount." }]}
              >
                <InputNumber
                  min={0.01}
                  style={{ width: "100%" }}
                  prefix={currencySymbol}
                  placeholder={preferredCurrency === "INR" ? "50000" : "500"}
                />
              </Form.Item>
              <Form.Item label={`Already Saved (${currencySymbol})`} name="currentAmount">
                <InputNumber
                  min={0}
                  style={{ width: "100%" }}
                  prefix={currencySymbol}
                  placeholder="0"
                />
              </Form.Item>
            </div>
            <div className="goals-form-row">
              <Form.Item label="Category" name="category">
                <Select>
                  {GOAL_CATEGORIES.map((c) => (
                    <Select.Option key={c} value={c}>
                      {c}
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
              <Form.Item label="Target Date (Optional)" name="deadline">
                <DatePicker style={{ width: "100%" }} format="YYYY-MM-DD" />
              </Form.Item>
            </div>
            <Form.Item label="Notes (Optional)" name="notes">
              <Input.TextArea rows={2} placeholder="Any motivation or notes..." />
            </Form.Item>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Button onClick={() => setModalVisible(false)}>Cancel</Button>
              <Button type="primary" htmlType="submit">
                {editingGoal ? "Save Changes" : "Create Goal"}
              </Button>
            </div>
          </Form>
        </Modal>

        {/* Contribute Modal */}
        <Modal
          title={contributeGoal ? `Add Funds — ${contributeGoal.goalName}` : "Add Funds"}
          open={Boolean(contributeGoal)}
          onCancel={() => {
            setContributeGoal(null);
            contributeForm.resetFields();
          }}
          footer={null}
          width={420}
          destroyOnClose
        >
          <Form form={contributeForm} layout="vertical" onFinish={handleContribute}>
            <Form.Item
              label={`Contribution Amount (${currencySymbol})`}
              name="amount"
              extra={
                preferredCurrency !== "INR"
                  ? `Entered in ${preferredCurrency} • saved safely to INR ledger`
                  : undefined
              }
              rules={[{ required: true, message: "Enter an amount to add." }]}
            >
              <InputNumber
                min={0.01}
                style={{ width: "100%" }}
                size="large"
                prefix={currencySymbol}
                placeholder={preferredCurrency === "INR" ? "e.g., 2500" : "e.g., 25"}
              />
            </Form.Item>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Button onClick={() => setContributeGoal(null)}>Cancel</Button>
              <Button type="primary" htmlType="submit" icon={<RiseOutlined />}>
                Add Contribution
              </Button>
            </div>
          </Form>
        </Modal>
      </div>
    </Layout>
  );
};

export default SavingsGoals;
