
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import type { Order, OrderItem, Governorate } from "@/lib/types";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusBadge } from "@/components/status-badge";
import { RowActions } from "./row-actions";
import { ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";

export const getOrderColumns = (language: 'ar' | 'en', governorates: Governorate[], onUpdate: () => void): ColumnDef<Order>[] => [
  {
    id: "select",
    header: ({ table }) => (
      <Checkbox
        checked={
          table.getIsAllPageRowsSelected() ||
          (table.getIsSomePageRowsSelected() && "indeterminate")
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label="Select all"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label="Select row"
      />
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: "id",
    header: language === 'ar' ? "رقم الاوردر" : "Order ID",
    cell: ({ row }) => row.original.id || '-',
  },
  {
    id: "customer",
    accessorFn: (row) => `${row.customerName || ''} ${row.customerPhone1 || ''} ${row.customerPhone2 || ''} ${row.facebookName || ''}`,
    header: language === 'ar' ? "العميل" : "Customer",
    cell: ({ row }) => (
      <div>
        <div className="font-medium">{row.original.customerName || '-'}</div>
        <div className="text-sm text-muted-foreground">{row.original.customerPhone1 || ''}</div>
      </div>
    )
  },
  {
    id: "items",
    header: language === 'ar' ? "الأصناف" : "Items",
    cell: ({ row }) => {
      const items: OrderItem[] = Array.isArray(row.original.items) ? row.original.items : Object.values(row.original.items || {});
      return (
        <div className="max-w-[200px] truncate text-xs text-muted-foreground" title={items.map(i => `${i.productName} (${i.quantity})`).join(', ')}>
          {items.map(i => `${i.productName} (${i.quantity})`).join(', ')}
        </div>
      );
    }
  },
  {
    accessorKey: "governorateId",
    header: () => <div className="text-start">{language === 'ar' ? "المحافظة" : "Governorate"}</div>,
    cell: ({ row }) => {
      const govId = row.original.governorateId || "alex"; // Default to Alexandria for legacy orders
      const gov = governorates.find(g => g.id === govId);
      return <div className="text-start font-medium text-xs">{gov?.name || govId || '-'}</div>;
    },
  },
  {
    accessorKey: "status",
    header: () => <div className="text-center">{language === 'ar' ? "الحالة" : "Status"}</div>,
    cell: ({ row }) => <div className="text-center">{row.getValue("status") ? <StatusBadge status={row.getValue("status")} /> : '-'}</div>,
  },
  {
    accessorKey: "total",
    header: ({ column }) => {
      return (
        <div className="text-end">
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            {language === 'ar' ? "الاجمالي" : "Total"}
            <ArrowUpDown className={language === 'ar' ? 'ms-2 h-4 w-4' : 'ml-2 h-4 w-4'} />
          </Button>
        </div>
      );
    },
    cell: ({ row }) => {
      const amount = parseFloat(row.getValue("total"));
      if (isNaN(amount)) {
          return <div className="text-end font-medium">-</div>;
      }
      return <div className="text-end font-medium">{formatCurrency(amount, language)}</div>;
    },
  },
   {
    id: "totalCommission",
    accessorFn: (row) => row.totalCommission || 0,
    header: ({ column }) => {
       return (
        <div className="hidden lg:table-cell text-end">
           <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            {language === 'ar' ? "إجمالي العمولة" : "Total Commission"}
            <ArrowUpDown className={language === 'ar' ? 'ms-2 h-4 w-4' : 'ml-2 h-4 w-4'} />
          </Button>
        </div>
       )
    },
    cell: ({ row }) => {
      const totalCommission = row.original.totalCommission || 0;

      if (row.original.status === 'ملغي') {
        return <div className="hidden lg:table-cell text-end font-medium">-</div>;
      }
      
      return <div className="hidden lg:table-cell text-end font-medium">{formatCurrency(totalCommission, language)}</div>;
    },
  },
  {
    accessorKey: "moderatorName",
    header: () => <div className="hidden lg:table-cell text-start">{language === 'ar' ? "المودريتور" : "Moderator"}</div>,
    cell: ({ row }) => <div className="hidden lg:table-cell">{row.original.moderatorName || '-'}</div>,
  },
  {
    accessorKey: "createdAt",
    header: ({ column }) => (
      <div className="hidden md:table-cell">
       <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            {language === 'ar' ? "التاريخ" : "Date"}
            <ArrowUpDown className={language === 'ar' ? 'ms-2 h-4 w-4' : 'ml-2 h-4 w-4'} />
          </Button>
      </div>
    ),
    cell: ({ row }) => {
      const date = row.getValue("createdAt");
      return <div className="hidden md:table-cell">{date ? new Date(date as string).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US') : '-'}</div>
    },
  },
  {
    id: "actions",
    header: () => <div className="text-center">{language === 'ar' ? "الإجراءات" : "Actions"}</div>,
    cell: ({ row }) => {
      return <div className="text-center"><RowActions order={row.original} onUpdate={onUpdate} /></div>;
    },
  },
];
