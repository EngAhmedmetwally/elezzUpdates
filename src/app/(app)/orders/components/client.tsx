
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/components/language-provider";
import type { Order, OrderStatus, OrderItem, Governorate } from "@/lib/types";
import { useIsMobile } from "@/hooks/use-mobile";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { RowActions } from "./row-actions";
import { formatCurrency } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { OrderQuickView } from "./order-quick-view";
import { MapPin } from "lucide-react";


interface DataTableProps<TData extends Order, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  onUpdate: () => void;
  statuses: OrderStatus[];
  governorates?: Governorate[];
}

export function OrdersClient<TData extends Order, TValue>({
  columns,
  data,
  onUpdate,
  statuses,
  governorates = [],
}: DataTableProps<TData, TValue>) {
  const router = useRouter();
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [rowSelection, setRowSelection] = React.useState({});
  const [previewOrderId, setPreviewOrderId] = React.useState<string | null>(null);
  const { language } = useLanguage();
  const isMobile = useIsMobile();

  // Long Press Detection Logic
  const timerRef = React.useRef<NodeJS.Timeout | null>(null);
  const isLongPress = React.useRef(false);
  const startPos = React.useRef({ x: 0, y: 0 });
  const hasMoved = React.useRef(false);

  const onTouchStart = (e: React.PointerEvent, id: string) => {
    isLongPress.current = false;
    hasMoved.current = false;
    startPos.current = { x: e.clientX, y: e.clientY };
    
    timerRef.current = setTimeout(() => {
      if (!hasMoved.current) {
        isLongPress.current = true;
        if (window.navigator.vibrate) window.navigator.vibrate(50);
        setPreviewOrderId(id);
      }
    }, 600);
  };

  const onTouchMove = (e: React.PointerEvent) => {
    const moveX = Math.abs(e.clientX - startPos.current.x);
    const moveY = Math.abs(e.clientY - startPos.current.y);
    if (moveX > 10 || moveY > 10) {
      hasMoved.current = true;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const onTouchEnd = (order: TData) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!isLongPress.current && !hasMoved.current) {
      handleRowClick(order);
    }
  };

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    onSortingChange: setSorting,
    getSortedRowModel: getSortedRowModel(),
    onRowSelectionChange: setRowSelection,
    state: {
      sorting,
      rowSelection,
    },
  });

  const handleRowClick = (order: TData) => {
    const url = order.path
      ? `/orders/${order.id}?path=${encodeURIComponent(order.path)}`
      : `/orders/${order.id}`;
    router.push(url);
  };

  if (isMobile) {
    return (
      <div className="pt-2">
        <div className="space-y-4">
          {table.getRowModel().rows?.length ? (
            table.getRowModel().rows.map((row) => {
              const selectCell = row.getVisibleCells().find(cell => cell.column.id === 'select');
              const totalCommission = row.original.totalCommission || 0;
              const items: OrderItem[] = Array.isArray(row.original.items) ? row.original.items : Object.values(row.original.items || {});
              
              const govId = row.original.governorateId || "alex";
              const gov = governorates.find(g => g.id === govId);
              
              return (
                <Card 
                  key={row.id} 
                  data-state={row.getIsSelected() && "selected"} 
                  className="data-[state=selected]:bg-muted/50 cursor-pointer active:scale-[0.98] transition-transform select-none border-2"
                  onPointerDown={(e) => onTouchStart(e, row.original.id)}
                  onPointerMove={onTouchMove}
                  onPointerUp={() => onTouchEnd(row.original)}
                  onPointerLeave={() => { if(timerRef.current) clearTimeout(timerRef.current); }}
                >
                  <CardHeader className="p-4">
                    <div className="flex items-start gap-4">
                       <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                        {selectCell && flexRender(
                            selectCell.column.columnDef.cell,
                            selectCell.getContext()
                        )}
                      </div>
                      <div className="flex-1 text-start">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="font-black text-lg">#{row.original.id}</span>
                            <div className="flex items-center gap-1 text-[10px] font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full border border-orange-100">
                                <MapPin className="h-3 w-3" />
                                {gov?.name || govId}
                            </div>
                        </div>
                        <div className="text-xs text-muted-foreground font-medium">{new Date(row.original.createdAt).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US')}</div>
                      </div>
                      <StatusBadge status={row.original.status} className="shrink-0" />
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-0 space-y-4">
                    <div className="text-start">
                      <div className="font-black text-base text-slate-900 dark:text-slate-100">{row.original.customerName}</div>
                      <div className="text-sm font-bold text-green-600">{row.original.customerPhone1}</div>
                      <div className="mt-2 text-xs text-muted-foreground italic line-clamp-1 bg-muted/30 p-1 rounded">
                        {items.map(i => `${i.productName} (${i.quantity})`).join(', ')}
                      </div>
                    </div>
                    <div className="flex justify-between items-end border-t pt-3">
                      <div className="flex gap-4 items-end">
                        <div className="text-start">
                          <div className="text-[10px] font-bold text-muted-foreground uppercase">{language === 'ar' ? 'الإجمالي' : 'Total'}</div>
                          <div className="font-black text-lg text-primary">
                            {formatCurrency(row.original.total, language)}
                          </div>
                        </div>
                        {row.original.status !== 'ملغي' && (
                            <div className="text-start">
                                <div className="text-[10px] font-bold text-muted-foreground uppercase">{language === 'ar' ? 'العمولة' : 'Comm.'}</div>
                                <div className="font-bold text-sm text-orange-600">
                                  {formatCurrency(totalCommission, language)}
                                </div>
                            </div>
                        )}
                      </div>
                      <div onClick={(e) => e.stopPropagation()}>
                        <RowActions order={row.original} onUpdate={onUpdate} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })
          ) : (
            <div className="h-24 text-center flex items-center justify-center">
              {language === 'ar' ? 'لا توجد نتائج.' : 'No results.'}
            </div>
          )}
        </div>
        <Dialog open={!!previewOrderId} onOpenChange={(open) => !open && setPreviewOrderId(null)}>
            <DialogContent className="sm:max-w-4xl max-h-[95vh] p-0 overflow-hidden">
                <DialogHeader className="sr-only">
                    <DialogTitle>{language === 'ar' ? 'معاينة الطلب' : 'Order Preview'}</DialogTitle>
                    <DialogDescription>Quick view of order details and actions.</DialogDescription>
                </DialogHeader>
                {previewOrderId && <OrderQuickView orderId={previewOrderId} onClose={() => setPreviewOrderId(null)} />}
            </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="pt-2">
      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                  className="cursor-pointer select-none active:bg-muted/80 transition-colors"
                  onPointerDown={(e) => onTouchStart(e, row.original.id)}
                  onPointerMove={onTouchMove}
                  onPointerUp={() => onTouchEnd(row.original)}
                  onPointerLeave={() => { if(timerRef.current) clearTimeout(timerRef.current); }}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell 
                      key={cell.id}
                      onClick={
                        cell.column.id === 'select' || cell.column.id === 'actions' 
                          ? (e) => e.stopPropagation() 
                          : undefined
                      }
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  {language === 'ar' ? 'لا توجد نتائج.' : 'No results.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <Dialog open={!!previewOrderId} onOpenChange={(open) => !open && setPreviewOrderId(null)}>
          <DialogContent className="sm:max-w-4xl max-h-[95vh] p-0 overflow-hidden">
              <DialogHeader className="sr-only">
                  <DialogTitle>{language === 'ar' ? 'معاينة الطلب' : 'Order Preview'}</DialogTitle>
                  <DialogDescription>Quick view of order details and actions.</DialogDescription>
              </DialogHeader>
              {previewOrderId && <OrderQuickView orderId={previewOrderId} onClose={() => setPreviewOrderId(null)} />}
          </DialogContent>
      </Dialog>
    </div>
  );
}
