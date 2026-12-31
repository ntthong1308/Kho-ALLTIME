export type UserRole = 'ADMIN' | 'STAFF';

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export interface UserSummary {
  id: number;
  fullName: string;
  username: string;
  role: UserRole;
  isActive: boolean;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  user: UserSummary;
}

export interface ApiErrorPayload {
  status: number;
  message: string;
  fieldErrors?: Record<string, string>;
}

export interface Product {
  id: number;
  code: string;
  name: string;
  unit: string;
  baseUnit: string | null;
  conversionRate: number;
  allowableVariance: number;
  varianceUnit: string | null;
  minStock: number;
  currentStock: number;
  barStock: number;
  isActive: boolean;
  totalIn: number;
  totalOut: number;
  stockStatus: StockStatus;
  suggestedOrderQty: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface StockCardEntry {
  transactionId: number;
  transactionCode: string;
  type: string;
  txDate: string;
  shiftName: string | null;
  branchName: string | null;
  createdByName: string;
  note: string | null;
  status: string;
  quantity: number;
  stockDelta: number;
  stockBefore: number;
  stockAfter: number;
  waiveReturn: boolean;
  createdAt: string;
}

export interface ProductImportRow {
  code: string;
  name: string;
  unit: string;
  baseUnit: string | null;
  conversionRate: number;
  allowableVariance: number;
  varianceUnit: string | null;
  minStock: number;
  currentStock: number;
  isActive: boolean;
}

export interface ProductImportResult {
  createdCount: number;
  updatedCount: number;
  errors: string[];
}

export type TransactionType =
  | 'STOCK_IN'
  | 'STOCK_OUT'
  | 'WASTE_OUT'
  | 'STOCKTAKE'
  | 'LOAN_OUT'
  | 'LOAN_RETURN';

export interface LookupOption {
  id: number;
  name: string;
  extra: string | null;
  isActive: boolean;
}

export interface TransactionItem {
  id: number;
  productId: number;
  productCode: string;
  productName: string;
  unit: string;
  quantity: number;
  stockDelta: number;
  stockBefore: number;
  stockAfter: number;
  waiveReturn: boolean;
}

export interface StockTransaction {
  id: number;
  code: string;
  type: TransactionType;
  txDate: string;
  shiftId: number | null;
  shiftName: string | null;
  branchId: number | null;
  branchName: string | null;
  createdById: number;
  createdByName: string;
  note: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  status: 'POSTED' | 'CANCELLED';
  createdAt: string;
  items: TransactionItem[];
}

export interface LoanSummaryItem {
  productId: number;
  productCode: string;
  productName: string;
  unit: string;
  borrowedByBranch: Record<string, number>;
  selectedBranchBorrowed: number;
  selectedBranchReturned: number;
  selectedBranchWaived: number;
  remainingDebt: number;
  historyNote: string;
}

export interface LoanSummaryResponse {
  selectedBranchId: number | null;
  selectedBranchName: string | null;
  totalDebtItemsCount: number;
  items: LoanSummaryItem[];
}

export interface RecipeLine {
  id: number | null;
  productId: number;
  productCode: string;
  productName: string;
  warehouseUnit: string;
  baseUnit: string;
  conversionRate: number;
  quantityPerUnit: number;
  recipeUnit: string;
  note: string | null;
}

export interface MenuItem {
  id: number;
  code: string;
  name: string;
  category: string | null;
  isActive: boolean;
  recipes: RecipeLine[];
}

export interface SalesItemOutput {
  menuItemId: number;
  menuItemCode: string;
  menuItemName: string;
  soldQty: number;
  unit?: string;
}

export interface SalesLogResponse {
  id: number | null;
  salesDate: string;
  shiftId: number | null;
  shiftName: string | null;
  note: string | null;
  items: SalesItemOutput[];
}

export interface ExcelUnmatchedRow {
  rowNumber: number;
  itemCode: string;
  itemName: string;
  soldQty: number;
  unit?: string;
}

export interface ExcelImportPreviewResponse {
  sheetUsed: string;
  detectedFromDate?: string | null;
  detectedToDate?: string | null;
  totalRowsRead: number;
  totalMatchedQty: number;
  matchedItems: SalesItemOutput[];
  unmatchedItems: ExcelUnmatchedRow[];
}

export type VarianceEvaluation =
  | 'MATCHED'
  | 'WITHIN_ALLOWANCE'
  | 'OVER_VARIANCE'
  | 'MISSING_STOCK_OUT';

export interface ReconciliationRow {
  productId: number;
  productCode: string;
  productName: string;
  warehouseUnit: string;
  baseUnit: string;
  conversionRate: number;
  allowableVariance: number;
  varianceUnit: string;
  theoreticalBaseQty: number;
  theoreticalWarehouseQty: number;
  actualOutBaseQty: number;
  actualOutWarehouseQty: number;
  wasteBaseQty: number;
  wasteWarehouseQty: number;
  varianceBaseQty: number;
  varianceWarehouseQty: number;
  evaluation: VarianceEvaluation;
}

export interface BarStockMonthlyItem {
  id: number;
  code: string;
  name: string;
  unit: string;
  baseUnit: string | null;
  conversionRate: number;
  currentStock: number;
  barStock: number;
  monthlyInFromMain: number;
  prevMonthInFromMain: number;
  cumulativeUpToMonthEnd: number;
  monthlyWaste: number;
  openingBarStock: number;
  monthlySoldConsumed: number;
  closingBarStock: number;
}

export interface ReconciliationResponse {
  salesDate: string;
  fromDate: string;
  toDate: string;
  shiftId: number | null;
  shiftName: string | null;
  soldSummary: SalesItemOutput[];
  rows: ReconciliationRow[];
}

export interface ShiftItem {
  id: number;
  name: string;
  isActive: boolean;
}

export interface BranchItem {
  id: number;
  name: string;
  note: string | null;
  isActive: boolean;
}

export interface AuditLogEntry {
  id: number;
  entityType: string;
  entityId: string;
  action: string;
  actorName: string;
  oldData: string | null;
  newData: string | null;
  reason: string | null;
  createdAt: string;
}




