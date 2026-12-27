import React, { useState, useEffect } from "react";
import {
  Card,
  Button,
  Modal,
  Form,
  Input,
  Select,
  Popconfirm,
  Tag,
  Space,
  Empty,
  Spin,
} from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  EditFilled,
} from "@ant-design/icons";
import Layout from "../../components/Layout/Layout";
import { useApiWithMessage } from "../../hooks/useApi";
import {
  AVAILABLE_ICONS,
  COLOR_OPTIONS,
  getIconComponent,
} from "../../utils/categoryIcons";
import "./CategoryManagement.css";
import "../TransactionFormModal.css";

const { Option } = Select;

const CategoryManagement = () => {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [form] = Form.useForm();
  const { request } = useApiWithMessage();

  // Fetch all categories
  const fetchCategories = async () => {
    setLoading(true);
    const result = await request(
      {
        url: "/api/v1/categories/all",
        method: "GET",
        requiresAuth: true,
      },
      {
        showSuccess: false,
        showError: true,
      }
    );

    setLoading(false);

    if (result.data?.categories?.custom) {
      setCategories(result.data.categories.custom);
    }
  };

  useEffect(() => {
    fetchCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle create/update category
  const handleSubmit = async (values) => {
    try {
      if (editingCategory) {
        // Update existing category
        const result = await request(
          {
            url: `/api/v1/categories/${editingCategory.categoryId}`,
            method: "PUT",
            data: values,
            requiresAuth: true,
          },
          {
            successMessage: "Category updated successfully",
            showError: true,
          }
        );

        if (!result.error) {
          setModalVisible(false);
          setEditingCategory(null);
          form.resetFields();
          fetchCategories();
        }
      } else {
        // Create new category
        const result = await request(
          {
            url: "/api/v1/categories/create",
            method: "POST",
            data: values,
            requiresAuth: true,
          },
          {
            successMessage: "Category created successfully",
            showError: true,
          }
        );

        if (!result.error) {
          setModalVisible(false);
          form.resetFields();
          fetchCategories();
        }
      }
    } catch (error) {
      console.error("Error saving category:", error);
    }
  };

  // Handle delete category
  const handleDelete = async (categoryId) => {
    const result = await request(
      {
        url: `/api/v1/categories/${categoryId}`,
        method: "DELETE",
        requiresAuth: true,
      },
      {
        successMessage: "Category deleted successfully",
        showError: true,
      }
    );

    if (!result.error) {
      fetchCategories();
    }
  };

  // Open modal for editing
  const handleEdit = (category) => {
    setEditingCategory(category);
    form.setFieldsValue({
      name: category.name,
      icon: category.icon,
      color: category.color,
      type: category.type,
    });
    setModalVisible(true);
  };

  // Open modal for creating
  const handleCreate = () => {
    setEditingCategory(null);
    form.resetFields();
    setModalVisible(true);
  };

  return (
    <Layout>
      <div className="category-management-container">
        <Card className="category-management-card">
          <div className="category-header">
            <div>
              <h1 className="category-title">Manage Categories</h1>
              <p className="category-subtitle">
                Create and manage your custom transaction categories
              </p>
            </div>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              size="large"
              onClick={handleCreate}
              className="add-category-btn"
            >
              Add Category
            </Button>
          </div>

          {loading ? (
            <div className="loading-container">
              <Spin size="large" />
            </div>
          ) : categories.length === 0 ? (
            <Empty
              description="No custom categories yet. Create your first category!"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            >
              <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
                Create Category
              </Button>
            </Empty>
          ) : (
            <div className="categories-grid">
              {categories.map((category) => {
                const IconComponent = getIconComponent(category.icon);
                return (
                  <Card
                    key={category.categoryId}
                    className="category-card"
                    hoverable
                    style={{ borderLeft: `4px solid ${category.color}` }}
                  >
                    <div className="category-card-content">
                      <div className="category-icon-wrapper">
                        <IconComponent
                          style={{
                            fontSize: "32px",
                            color: category.color,
                          }}
                        />
                      </div>
                      <div className="category-info">
                        <h3 className="category-name">{category.name}</h3>
                        <div className="category-meta">
                          <Tag color={category.color}>{category.type}</Tag>
                        </div>
                      </div>
                      <div className="category-actions">
                        <Button
                          type="text"
                          icon={<EditOutlined />}
                          onClick={() => handleEdit(category)}
                          className="edit-btn"
                        >
                          Edit
                        </Button>
                        <Popconfirm
                          title="Delete Category"
                          description="Are you sure you want to delete this category? This action cannot be undone."
                          onConfirm={() => handleDelete(category.categoryId)}
                          okText="Yes, Delete"
                          cancelText="Cancel"
                          okButtonProps={{ danger: true }}
                        >
                          <Button
                            type="text"
                            danger
                            icon={<DeleteOutlined />}
                            className="delete-btn"
                          >
                            Delete
                          </Button>
                        </Popconfirm>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </Card>

        {/* Create/Edit Modal */}
        <Modal
          title={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {editingCategory ? (
                <EditFilled style={{ color: "var(--primary-color)" }} />
              ) : (
                <PlusOutlined style={{ color: "var(--primary-color)" }} />
              )}
              {editingCategory ? "Edit Category" : "Add Category"}
            </span>
          }
          open={modalVisible}
          onCancel={() => {
            setModalVisible(false);
            setEditingCategory(null);
            form.resetFields();
          }}
          destroyOnClose
          width={520}
          footer={[
            <Button
              key="cancel"
              onClick={() => {
                setModalVisible(false);
                setEditingCategory(null);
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
                : editingCategory
                ? "Update Category"
                : "Add Category"}
            </Button>,
          ]}
        >
          <Form
            form={form}
            layout="vertical"
            onFinish={handleSubmit}
            initialValues={{
              icon: "FolderOutlined",
              color: "#2563eb",
              type: "Both",
            }}
          >
            <Form.Item
              label="Category Name"
              name="name"
              rules={[
                { required: true, message: "Please enter category name!" },
                { max: 50, message: "Category name cannot exceed 50 characters!" },
              ]}
            >
              <Input placeholder="e.g., Groceries, Rent, Freelance" size="large" />
            </Form.Item>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
              <Form.Item
                label="Type"
                name="type"
                rules={[{ required: true, message: "Please select type!" }]}
              >
                <Select placeholder="Select type" size="large">
                  <Option value="Income">Income</Option>
                  <Option value="Expense">Expense</Option>
                  <Option value="Both">Both</Option>
                </Select>
              </Form.Item>

              <Form.Item
                label="Icon"
                name="icon"
                rules={[{ required: true, message: "Please select an icon!" }]}
              >
                <Select
                  placeholder="Select icon"
                  size="large"
                  showSearch
                  filterOption={(input, option) =>
                    (option?.children?.props?.children?.[1] || "")
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
                >
                  {AVAILABLE_ICONS.map((icon) => {
                    const IconComponent = icon.component;
                    return (
                      <Option key={icon.name} value={icon.name}>
                        <Space>
                          <IconComponent style={{ fontSize: "15px" }} />
                          <span>{icon.name}</span>
                        </Space>
                      </Option>
                    );
                  })}
                </Select>
              </Form.Item>
            </div>

            <Form.Item
              label="Color"
              name="color"
              rules={[{ required: true, message: "Please select a color!" }]}
              style={{ marginBottom: 0 }}
            >
              <Select placeholder="Select color" size="large">
                {COLOR_OPTIONS.map((color) => (
                  <Option key={color} value={color}>
                    <Space>
                      <div
                        style={{
                          width: "16px",
                          height: "16px",
                          backgroundColor: color,
                          borderRadius: "4px",
                          display: "inline-block",
                          border: "1px solid rgba(148, 163, 184, 0.3)",
                        }}
                      />
                      <span>{color}</span>
                    </Space>
                  </Option>
                ))}
              </Select>
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </Layout>
  );
};

export default CategoryManagement;
