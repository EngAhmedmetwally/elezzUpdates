
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { PlusCircle, Upload, Download, MoreHorizontal, MapPin, Search, AlertCircle, RefreshCw } from "lucide-react";
import { OrdersClient } from "./components/client";
import { getOrderColumns } from "./components/columns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { OrderForm } from "./new/order-form";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/hooks/use-toast";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { DatePicker } from "@/components/ui/datepicker";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OrdersStatusPieChart } from "./components/orders-status-pie-chart";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDatabase, useUser, useMemoFirebase } from "@/firebase";
import { ref, query, limitToLast, get, orderByChild, equalTo } from "firebase/database";
import type { Order, OrderStatus, Governorate } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import { subDays } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";


export default function OrdersPage() {
  const [isNewOrderOpen, setIsNewOrderOpen] = React.useState(false);
  const { language } = useLanguage();
  const { toast } = useToast();
  const { user } = useUser();
  const database = useDatabase();

  const ordersQuery = useMemoFirebase(() => {
    if (!database) return null;
    return query(ref(database, 'orders'), limitToLast(200));
  }, [database]);

  const { data: recentOrders, isLoading } = useRealtimeCachedCollection<Order>('orders', ordersQuery);
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');
  
  const [extraFoundOrders, setExtraFoundOrders] = React.useState<Order[]>([]);
  const [isDeepSearching, setIsDeepSearching] = React.useState(false);
  const [searchNotFound, setSearchNotFound] = React.useState(false);

  const [fromDate, setFromDate] = React.useState<Date | undefined>(subDays(new Date(), 7));
  const [toDate, setToDate] = React.useState<Date | undefined>(new Date());
  
  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [govFilter, setGovFilter] = React.useState("all");
  const [visibleCount, setVisibleCount] = React.useState(25);

  const isAdmin = React.useMemo(() => 
    user?.role === 'Admin' || user?.email === 'emergency.admin@elezz.com', 
  [user]);

  const hasMultiGovAccess = React.useMemo(() => 
    user?.governorateId === 'all' || user?.email === 'emergency.admin@elezz.com',
  [user]);

  const currentBranchName = React.useMemo(() => {
    if (!user) return "";
    if (user.governorateId === 'all') return language === 'ar' ? 'جميع المحافظات' : 'All Governorates';
    const gov = governorates?.find(g => g.id === user.governorateId);
    return gov?.name || user.governorateId || "";
  }, [user, governorates, language]);

  const columns = React.useMemo(() => getOrderColumns(language, governorates || [], () => {}), [language, governorates]);
  
  const combinedOrders = React.useMemo(() => {
    const map = new Map<string, Order>();
    // We use a temporary map to merge unique entries based on their DATABASE KEY (path or ID)
    recentOrders?.forEach(o => map.set(o.path || o.id, o));
    extraFoundOrders.forEach(o => map.set(o.path || o.id, o));
    return Array.from(map.values());
  }, [recentOrders, extraFoundOrders]);

  const filteredOrders = React.useMemo(() => {
    let result = [...combinedOrders];
    const isSpecificIdSearch = searchTerm && /^\d+$/.test(searchTerm);

    // If searching for a specific ID, we ignore date and branch filters to show the result immediately
    if (isSpecificIdSearch) {
        const lowerSearch = searchTerm.toLowerCase();
        return result.filter(order => 
            (order.id && String(order.id).toLowerCase() === lowerSearch)
        ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    // 1. Governorate & Personnel Visibility
    if (user) {
        if (!isAdmin && user.governorateId && user.governorateId !== 'all') {
            result = result.filter(order => (order.governorateId || "alex") === user.governorateId);
        }

        if (hasMultiGovAccess && govFilter !== 'all') {
            result = result.filter(order => (order.governorateId || "alex") === govFilter);
        }

        const canSeeAll = user.orderVisibility === 'all' || (user.role === 'Moderator' && user.orderVisibility !== 'own');

        if (!isAdmin && !canSeeAll) {
             if (user.role === 'Moderator') {
                 result = result.filter(order => order.moderatorId === user.id);
             } else if (user.role === 'Courier') {
                 result = result.filter(order => order.courierId === user.id);
             } else {
                 result = [];
             }
        }
    }

    // 2. Date Filter
    if (fromDate && toDate && !searchTerm) {
        const from = fromDate.getTime();
        const to = new Date(toDate).setHours(23, 59, 59, 999);
        result = result.filter(order => {
            if (!order.createdAt) return false;
            const orderDate = new Date(order.createdAt).getTime();
            return orderDate >= from && orderDate <= to;
        });
    }

    // 3. Search (Local)
    if (searchTerm) {
        const lowerSearch = searchTerm.toLowerCase();
        result = result.filter(order => 
            (order.id && String(order.id).toLowerCase().includes(lowerSearch)) ||
            (order.customerName && order.customerName.toLowerCase().includes(lowerSearch)) ||
            (order.customerPhone1 && order.customerPhone1.includes(searchTerm)) ||
            (order.facebookName && order.facebookName.toLowerCase().includes(lowerSearch))
        );
    }

    // 4. Status Filter
    if (statusFilter !== "all") {
        result = result.filter(order => order.status === statusFilter);
    }
    
    return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [combinedOrders, user, fromDate, toDate, searchTerm, statusFilter, govFilter, isAdmin, hasMultiGovAccess]);

  // Deep Archive Search Logic
  React.useEffect(() => {
      const handleDeepSearch = async () => {
          if (!database || !searchTerm || searchTerm.length < 3) {
              setSearchNotFound(false);
              return;
          }
          
          if (/^\d+$/.test(searchTerm)) {
              // Check if we already have it locally
              const alreadyFound = combinedOrders.filter(o => o.id === searchTerm);
              
              setIsDeepSearching(true);
              setSearchNotFound(false);
              try {
                  // NEW: Use RTDB Query with Index for ALL duplicates
                  const idQuery = query(ref(database, 'orders'), orderByChild('id'), equalTo(searchTerm));
                  const snapshot = await get(idQuery);

                  if (snapshot.exists()) {
                      const data = snapshot.val();
                      const foundList: Order[] = Object.keys(data).map(key => ({
                          ...data[key],
                          id: searchTerm,
                          path: `orders/${key}`
                      }));

                      setExtraFoundOrders(prev => {
                          const existingPaths = new Set(prev.map(o => o.path));
                          const newOnes = foundList.filter(o => !existingPaths.has(o.path));
                          return [...prev, ...newOnes];
                      });
                  } else {
                      // Fallback for older lookup system
                      const lookupSnap = await get(ref(database, `order-lookup/${searchTerm}`));
                      if (lookupSnap.exists()) {
                          const path = lookupSnap.val();
                          const orderSnap = await get(ref(database, path));
                          if (orderSnap.exists()) {
                              setExtraFoundOrders(prev => [...prev, { ...orderSnap.val(), id: searchTerm, path }]);
                          }
                      } else if (alreadyFound.length === 0) {
                          setSearchNotFound(true);
                      }
                  }
              } catch (e) {
                  console.error("Deep search error:", e);
              } finally {
                  setIsDeepSearching(false);
              }
          }
      };

      const timer = setTimeout(handleDeepSearch, 600);
      return () => clearTimeout(timer);
  }, [searchTerm, database, combinedOrders]);

  const displayedOrders = React.useMemo(() => {
    return filteredOrders.slice(0, visibleCount);
  }, [filteredOrders, visibleCount]);
  
  const hasMoreOrders = visibleCount < filteredOrders.length;
  const loadMoreOrders = () => setVisibleCount(prev => prev + 25);
  
  const uniqueOrderStatuses: OrderStatus[] = ["تم التسجيل", "قيد التجهيز", "تم الشحن", "معلق", "مكتمل", "ملغي"];

  const ordersByStatus = React.useMemo(() => {
    const counts = filteredOrders.reduce((acc, order) => {
        if (order.status) acc[order.status] = (acc[order.status] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [filteredOrders]);

  const duplicatesCount = React.useMemo(() => {
      if (!searchTerm) return 0;
      return filteredOrders.filter(o => o.id === searchTerm).length;
  }, [filteredOrders, searchTerm]);

  return (
    <div>
      <PageHeader 
        title={
          <div className="flex flex-col">
            <span className="text-orange-600">{language === 'ar' ? 'الطلبات' : 'Orders'}</span>
            <span className="text-xs font-normal text-muted-foreground mt-1">
              {language === 'ar' ? 'الفرع:' : 'Branch:'} {currentBranchName}
            </span>
          </div>
        }
      >
        <div className="flex flex-wrap gap-2">
            <Dialog open={isNewOrderOpen} onOpenChange={setIsNewOrderOpen}>
            <DialogTrigger asChild>
                <Button>
                <PlusCircle className="me-2 h-4 w-4" />
                {language === 'ar' ? 'طلب جديد' : 'New Order'}
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
                <DialogHeader>
                <DialogTitle>{language === 'ar' ? 'إنشاء طلب جديد' : 'Create New Order'}</DialogTitle>
                <DialogDescription>{language === 'ar' ? 'املأ التفاصيل أدناه لإنشاء طلب جديد.' : 'Fill in the details below to create a new order.'}</DialogDescription>
                </DialogHeader>
                <div className="py-4"><OrderForm onSuccess={() => setIsNewOrderOpen(false)} /></div>
            </DialogContent>
            </Dialog>
            
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline"><MoreHorizontal className="me-2 h-4 w-4" />{language === 'ar' ? 'إجراءات' : 'Actions'}</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                    <DropdownMenuItem onSelect={() => document.getElementById('import-orders')?.click()}>
                        <Upload className="me-2 h-4 w-4" />{language === 'ar' ? 'استيراد' : 'Import'}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>

        <input type="file" id="import-orders" className="hidden" accept=".xlsx, .xls, .csv" onChange={() => {}} />
      </PageHeader>
      
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-4 items-start">
        <div className="lg:col-span-3 space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
                <DatePicker date={fromDate} onDateChange={setFromDate} placeholder={language === 'ar' ? 'من تاريخ' : 'From date'} />
            </div>
            <div className="flex-1">
                <DatePicker date={toDate} onDateChange={setToDate} placeholder={language === 'ar' ? 'إلى تاريخ' : 'To date'} />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 items-center">
              {hasMultiGovAccess && (
                  <div className="w-full sm:w-64">
                    <Select value={govFilter} onValueChange={setGovFilter}>
                        <SelectTrigger className="w-full">
                            <div className="flex items-center gap-2">
                                <MapPin className="h-4 w-4 text-muted-foreground" />
                                <SelectValue placeholder={language === 'ar' ? "تصفية بالمحافظة" : "Filter by Governorate"} />
                            </div>
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">{language === 'ar' ? "كل المحافظات" : "All Governorates"}</SelectItem>
                            {governorates?.map(gov => (
                                <SelectItem key={gov.id} value={gov.id}>{gov.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                  </div>
              )}
              <Select
                value={statusFilter}
                onValueChange={setStatusFilter}
              >
                <SelectTrigger className="w-full sm:w-64">
                  <SelectValue placeholder={language === 'ar' ? "فلترة حسب الحالة" : "Filter by status"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{language === 'ar' ? "كل الحالات" : "All Statuses"}</SelectItem>
                  {uniqueOrderStatuses.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              {searchTerm && (
                  <Button variant="ghost" size="sm" onClick={() => { setSearchTerm(""); setExtraFoundOrders([]); }} className="text-muted-foreground">
                      <RefreshCw className="h-3 w-3 me-1" />
                      {language === 'ar' ? 'مسح البحث' : 'Clear'}
                  </Button>
              )}
          </div>
          
          {duplicatesCount > 1 && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg flex items-center gap-2 text-sm">
                <AlertCircle className="h-4 w-4" />
                <span>
                    {language === 'ar' 
                        ? `تنبيه: تم العثور على ${duplicatesCount} سجلات تحمل نفس الرقم "${searchTerm}". يرجى مراجعة البيانات.` 
                        : `Warning: Found ${duplicatesCount} entries with ID "${searchTerm}". Please review.`}
                </span>
            </div>
          )}
        </div>
        <Card className="lg:col-span-1">
            <CardHeader className="p-4"><CardTitle className="text-sm font-medium">{language === 'ar' ? 'ملخص الحالات' : 'Status Summary'}</CardTitle></CardHeader>
            <CardContent className="p-4">
                <OrdersStatusPieChart data={ordersByStatus} />
                <div className="mt-4 space-y-2">
                    {isDeepSearching && (
                        <div className="flex items-center justify-center gap-2 text-[10px] text-primary animate-pulse font-bold">
                            <Search className="h-3 w-3" />
                            {language === 'ar' ? 'جاري البحث في قاعدة البيانات...' : 'Searching database...'}
                        </div>
                    )}
                    {searchNotFound && searchTerm && (
                        <div className="flex items-center justify-center gap-2 text-[10px] text-destructive font-bold">
                            <AlertCircle className="h-3 w-3" />
                            {language === 'ar' ? 'رقم الطلب غير موجود نهائياً' : 'Order ID not found in database'}
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <div className="space-y-4">
            <div className="flex items-center py-4"><Skeleton className="h-10 w-full max-w-sm" /></div>
            <div className="rounded-md border p-4"><div className="space-y-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div></div>
        </div>
      ) : (
        <>
          <OrdersClient 
            data={displayedOrders} 
            columns={columns} 
            statuses={uniqueOrderStatuses} 
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            statusFilter={statusFilter}
            onStatusChange={setStatusFilter}
            onUpdate={() => {}} 
          />
          {hasMoreOrders && (
            <div className="flex justify-center mt-4">
              <Button onClick={loadMoreOrders} variant="outline">{language === 'ar' ? 'تحميل المزيد' : 'Load More'}</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
