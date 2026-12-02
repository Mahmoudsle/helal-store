import React from 'react';
import { SmartAssistantView } from './SmartAssistantView';

export interface StrictInvoiceItem {
  productName: string;
  quantity: number;
  unitCost: number;
  unitPrice?: number;
  sellingPrice?: number;
  total: number;
}

export interface StrictInvoiceExtraction {
  supplierName: string;
  invoiceNumber?: string;
  date?: string;
  items: StrictInvoiceItem[];
  subtotal: number;
  discount: number;
  totalAmount: number;
  paidAmount?: number;
  remainingAmount?: number;
  paymentMethod?: string;
  notes?: string;
}

export const AIToolsView: React.FC = () => {
  return <SmartAssistantView />;
};
