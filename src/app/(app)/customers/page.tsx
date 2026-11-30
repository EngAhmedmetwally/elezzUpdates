
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { useLanguage } from "@/components/language-provider";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { Customer, Order } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { CustomersClient } from "./components/client";
import { getCustomerColumns } from "./components/columns";
import { Button } from "@/components/ui/button";
import { Upload, Download, FileSpreadsheet, RefreshCw, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { useDatabase, useMemoFirebase, useUser } from "@/firebase";
import { ref, update, query, limitToLast, get } from "firebase/database";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type CustomerWithOrderCount = Customer & {
  id: string;
  orderCount: number;
  lastOrderDate: string;
};

export default function CustomersPage() {
  const { language } = useLanguage();
  const { toast } = useToast();
  const database = useDatabase();
  const { user } = useUser();
  const isAdmin = user?.role === 'Admin';

  // Memoize stable queries
  const customersQuery = useMemoFirebase(() => {
      if (!database) return null;
      return query(ref(database, 'customers'), limitToLast(300));
  }, [database]);

  const ordersQuery = useMemoFirebase(() => {
    if (!database) return null;
    return query(ref(database, 'orders'), limitToLast(100)); 
  }, [database]);

  const whatsappQuery = useMemoFirebase(() => {
      if (!database) return null;
      return query(ref(database, 'whatsapp-logs'), limitToLast(50));
  }, [database]);

  const { data: allCustomers, isLoading: isLoadingCustomers } = useRealtimeCachedCollection<Customer & {id: string}>('customers', customersQuery);
  const { data: allOrders, isLoading: isLoadingOrders } = useRealtimeCachedCollection<Order>('orders', ordersQuery);
  const { data: whatsappLogs, isLoading: isLoadingLogs } = useRealtimeCachedCollection<any>('whatsapp-logs', whatsappQuery);
  
  const [isExportDialogOpen, setIsExportDialogOpen] = React.useState(false);
  const [exportPassword, setExportPassword] = React.useState("");
  const [isRepairing, setIsRepairing] = React.useState(false);

  // Use a ref to track if initial data is ready to prevent flickering
  const initialReady = React.useRef(false);
  if (!isLoadingCustomers && allCustomers.length > 0) {
      initialReady.current = true;
  }

  const customersWithOrderData = React.useMemo((): CustomerWithOrderCount[] => {
    if (!allCustomers) return [];

    const localOrderStats = new Map<string, { count: number, lastDate: string }>();
    if (allOrders) {
        allOrders.forEach(order => {
            if (!order.customerPhone1) return;
            const current = localOrderStats.get(order.customerPhone1) || { count: 0, lastDate: '' };
            current.count += 1;
            if (!current.lastDate || order.createdAt > current.lastDate) {
                current.lastDate = order.createdAt;
            }
            localOrderStats.set(order.customerPhone1, current);
        });
    }

    return allCustomers.map(customer => {
        const local = localOrderStats.get(customer.customerPhone1);
        
        const finalCount = Math.max(customer.orderCount || 0, local?.count || 0);
        const finalDate = (local?.lastDate && (!customer.lastOrderDate || local.lastDate > customer.lastOrderDate))
            ? local.lastDate
            : (customer.lastOrderDate || '');

        return {
            ...customer,
            id: customer.id || customer.customerPhone1,
            orderCount: finalCount,
            lastOrderDate: finalDate,
        };
    });
  }, [allCustomers, allOrders]);

  const columns = React.useMemo(() => getCustomerColumns(language, whatsappLogs), [language, whatsappLogs]);

  const handleRepairStats = async () => {
      if (!database || !isAdmin) return;
      
      setIsRepairing(true);
      try {
          const ordersSnap = await get(ref(database, 'orders'));
          if (!ordersSnap.exists()) {
              toast({ title: language === 'ar' ? "لا توجد طلبات" : "No orders found" });
              setIsRepairing(false);
              return;
          }

          const allOrdersData = ordersSnap.val();
          const statsMap = new Map<string, { count: number, lastDate: string }>();

          Object.values(allOrdersData).forEach((order: any) => {
              const phone = order.customerPhone1;
              if (!phone) return;
              const current = statsMap.get(phone) || { count: 0, lastDate: '' };
              current.count += 1;
              if (!current.lastDate || order.createdAt > current.lastDate) {
                  current.lastDate = order.createdAt;
              }
              statsMap.set(phone, current);
          });

          const customersSnap = await get(ref(database, 'customers'));
          if (!customersSnap.exists()) return;

          const allCustomersData = customersSnap.val();
          const updates: { [key: string]: any } = {};
          let count = 0;

          Object.keys(allCustomersData).forEach(phone => {
              const stats = statsMap.get(phone);
              const cust = allCustomersData[phone];
              
              if (stats) {
                  if (cust.orderCount !== stats.count || cust.lastOrderDate !== stats.lastDate) {
                      updates[`customers/${phone}/orderCount`] = stats.count;
                      updates[`customers/${phone}/lastOrderDate`] = stats.lastDate;
                      count++;
                  }
              } else if (cust.orderCount !== 0) {
                  updates[`customers/${phone}/orderCount`] = 0;
                  updates[`customers/${phone}/lastOrderDate`] = "";
                  count++;
              }
          });

          if (count > 0) {
              await update(ref(database), updates);
              toast({ 
                  title: language === 'ar' ? "تم تحديث البيانات" : "Data Repaired", 
                  description: language === 'ar' ? `تم تحديث ${count} عميل.` : `Updated ${count} customers.` 
              });
          } else {
              toast({ title: language === 'ar' ? "البيانات سليمة بالفعل" : "Data is already accurate" });
          }
      } catch (e: any) {
          toast({ variant: "destructive", title: "Error", description: e.message });
      } finally {
          setIsRepairing(false);
      }
  };

  const handleCustomerUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!database) return;
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
            const data = e.target?.result;
            const workbook = XLSX.read(data, { type: 'binary' });
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const json: any[] = XLSX.utils.sheet_to_json(sheet);
            
            if (json.length === 0) return;

            const existingPhones = new Set(allCustomers?.map(c => c.id) || []);
            const updates: { [key: string]: any } = {};
            let count = 0;

            for (const row of json) {
                const p1 = row.customerPhone1 ? String(row.customerPhone1).replace(/\D/g, '') : null;
                if (!p1 || existingPhones.has(p1)) continue;

                updates[`customers/${p1}`] = {
                    customerName: String(row.customerName).trim(),
                    facebookName: row.facebookName ? String(row.facebookName).trim() : "",
                    customerPhone1: p1,
                    customerPhone2: row.customerPhone2 ? String(row.customerPhone2).replace(/\D/g, '') : "",
                    customerAddress: String(row.customerAddress || '').trim(),
                    zoning: String(row.zoning || '').trim(),
                    orderCount: 0,
                    lastOrderDate: ""
                };
                count++;
                existingPhones.add(p1);
            }

            if (count > 0) {
                await update(ref(database), updates);
                toast({ title: language === 'ar' ? "تم الاستيراد" : "Import Done", description: `${count} customers added.` });
            }
        } catch (error) {
            toast({ variant: "destructive", title: "Error" });
        }
      };
      reader.readAsBinaryString(file);
    }
  };

  return (
    <div>
      <PageHeader title={language === 'ar' ? 'العملاء' : 'Customers'}>
        <div className="flex flex-wrap gap-2">
            {isAdmin && (
                <Button 
                    variant="outline" 
                    className="text-orange-600 border-orange-600/30 hover:bg-orange-50"
                    onClick={handleRepairStats}
                    disabled={isRepairing}
                >
                    {isRepairing ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <RefreshCw className="me-2 h-4 w-4" />}
                    {language === 'ar' ? 'تحديث الإحصائيات' : 'Refresh Stats'}
                </Button>
            )}
            <Button variant="outline" onClick={() => setIsExportDialogOpen(true)}><FileSpreadsheet className="me-2 h-4 w-4" />{language === 'ar' ? 'استخراج' : 'Export'}</Button>
            <Button variant="outline" onClick={() => document.getElementById('imp-cust')?.click()}><Upload className="me-2 h-4 w-4" />{language === 'ar' ? 'استيراد' : 'Import'}</Button>
        </div>
        <input type="file" id="imp-cust" className="hidden" onChange={handleCustomerUpload} />
      </PageHeader>

      <Dialog open={isExportDialogOpen} onOpenChange={setIsExportDialogOpen}>
          <DialogContent>
              <DialogHeader><DialogTitle>Export Data</DialogTitle></DialogHeader>
              <div className="space-y-4 py-4"><Label>Password</Label><Input type="password" value={exportPassword} onChange={(e) => setExportPassword(e.target.value)} /></div>
              <DialogFooter><Button onClick={() => { if(exportPassword === "HamzaEzz") { toast({title: "Exporting..."}); setIsExportDialogOpen(false); } }}>Confirm</Button></DialogFooter>
          </DialogContent>
      </Dialog>

      {!initialReady.current && (isLoadingCustomers || isLoadingOrders) ? (
        <div className="space-y-4"><Skeleton className="h-10 w-full max-w-sm"/><Skeleton className="h-64 w-full"/></div>
      ) : (
        <CustomersClient data={customersWithOrderData} columns={columns} />
      )}
    </div>
  );
}
