import {
  FolderOutlined,
  FolderAddOutlined,
  FolderOpenOutlined,
  ShoppingOutlined,
  CarOutlined,
  HomeOutlined,
  MedicineBoxOutlined,
  BookOutlined,
  CoffeeOutlined,
  GiftOutlined,
  DollarOutlined,
  CreditCardOutlined,
  BankOutlined,
  ShoppingCartOutlined,
  HeartOutlined,
  TrophyOutlined,
  SettingOutlined,
  AppstoreOutlined,
} from "@ant-design/icons";

export const ICON_MAP = {
  FolderOutlined,
  FolderAddOutlined,
  FolderOpenOutlined,
  ShoppingOutlined,
  CarOutlined,
  HomeOutlined,
  MedicineBoxOutlined,
  BookOutlined,
  CoffeeOutlined,
  GiftOutlined,
  DollarOutlined,
  CreditCardOutlined,
  BankOutlined,
  ShoppingCartOutlined,
  HeartOutlined,
  TrophyOutlined,
  SettingOutlined,
  AppstoreOutlined,
};

export const AVAILABLE_ICONS = Object.entries(ICON_MAP).map(
  ([name, component]) => ({
    name,
    component,
  })
);

export const COLOR_OPTIONS = [
  "#2563eb",
  "#1e3a8a",
  "#f093fb",
  "#4facfe",
  "#00f2fe",
  "#43e97b",
  "#fa709a",
  "#fee140",
  "#30cfd0",
  "#a8edea",
  "#ff6b6b",
  "#ffa726",
  "#ab47bc",
  "#26a69a",
  "#42a5f5",
  "#66bb6a",
];

export const getIconComponent = (iconName) => {
  return ICON_MAP[iconName] || FolderOutlined;
};
