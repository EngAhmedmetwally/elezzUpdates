
"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { PlusCircle, Upload, MoreHorizontal, MapPin, Search, AlertCircle, RefreshCw, Database, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";


export default function OrdersPage() {
  const searchParams = useSearchParams();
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

  // Initialize search from URL if present
  React.useEffect(() => {
      const q = searchParams.get('search');
      if (q) setSearchTerm(q);
  }, [searchParams]);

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
    recentOrders?.forEach(o => map.set(o.path || o.id, o));
    extraFoundOrders.forEach(o => map.set(o.path || o.id, o));
    return Array.from(map.values());
  }, [recentOrders, extraFoundOrders]);

  const filteredOrders = React.useMemo(() => {
    let result = [...combinedOrders];
    const isSpecificIdSearch = searchTerm && /^\d+$/.test(searchTerm);

    // If it's a specific ID search (all digits), we prioritize strict ID matching
    if (isSpecificIdSearch && searchTerm.length > 2) {
        const lowerSearch = searchTerm.toLowerCase();
        return result.filter(order => 
            (order.id && String(order.id).toLowerCase() === lowerSearch)
        ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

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

    if (fromDate && toDate && !searchTerm) {
        const from = fromDate.getTime();
        const to = new Date(toDate).setHours(23, 59, 59, 999);
        result = result.filter(order => {
            if (!order.createdAt) return false;
            const orderDate = new Date(order.createdAt).getTime();
            return orderDate >= from && orderDate <= to;
        });
    }

    if (searchTerm) {
        const lowerSearch = searchTerm.toLowerCase();
        result = result.filter(order => 
            (order.id && String(order.id).toLowerCase().includes(lowerSearch)) ||
            (order.customerName && order.customerName.toLowerCase().includes(lowerSearch)) ||
            (order.customerPhone1 && order.customerPhone1.includes(searchTerm)) ||
            (order.facebookName && order.facebookName.toLowerCase().includes(lowerSearch))
        );
    }

    if (statusFilter !== "all") {
        result = result.filter(order => order.status === statusFilter);
    }
    
    return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [combinedOrders, user, fromDate, toDate, searchTerm, statusFilter, govFilter, isAdmin, hasMultiGovAccess]);

  React.useEffect(() => {
      const handleDeepSearch = async () => {
          if (!database || !searchTerm || searchTerm.length < 3) {
              setSearchNotFound(false);
              return;
          }
          
          // Only perform deep database query if it's potentially an ID or full phone
          if (/^\d+$/.test(searchTerm)) {
              const alreadyFound = combinedOrders.filter(o => o.id === searchTerm);
              
              setIsDeepSearching(true);
              setSearchNotFound(false);
              try {
                  // Search by internal 'id' field using the new index
                  const idQuery = query(ref(database, 'orders'), orderByChild('id'), equalTo(searchTerm));
                  const snapshot = await get(idQuery);

                  if (snapshot.exists()) {
                      const data = snapshot.val();
                      const foundList: Order[] = Object.keys(data).map(key => ({
                          ...data[key],
                          id: data[key].id || searchTerm,
                          path: `orders/${key}`
                      }));

                      setExtraFoundOrders(prev => {
                          const existingPaths = new Set(prev.map(o => o.path));
                          const newOnes = foundList.filter(o => !existingPaths.has(o.path));
                          return [...prev, ...newOnes];
                      });
                  } else {
                      // Fallback to lookup table
                      const lookupSnap = await get(ref(database, `order-lookup/${searchTerm}`));
                      if (lookupSnap.exists()) {
                          const path = lookupSnap.val();
                          const orderSnap = await get(ref(database, path));
                          if (orderSnap.exists()) {
                              setExtraFoundOrders(prev => {
                                  if (prev.some(o => o.path === path)) return prev;
                                  return [...prev, { ...orderSnap.val(), id: orderSnap.val().id || searchTerm, path }];
                              });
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
      if (!searchTerm || !/^\d+$/.test(searchTerm)) return 0;
      return combinedOrders.filter(o => o.id === searchTerm).length;
  }, [combinedOrders, searchTerm]);

  return (
    <div className="space-y-6">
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

      {/* Improved High-Visibility Search Section */}
      <Card className="border-primary shadow-lg overflow-hidden border-2">
        <CardContent className="p-5">
            <div className="flex flex-col md:flex-row gap-4 items-center">
                <div className="flex-1 w-full relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-6 w-6 text-primary z-10" />
                    <Input 
                        placeholder={language === 'ar' ? 'رقم طلب، هاتف، أو اسم العميل...' : 'Order ID, Phone, or Name...'}
                        className="h-14 pl-12 text-xl font-black border-primary focus-visible:ring-primary bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 placeholder:text-slate-500 placeholder:font-normal"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    {isDeepSearching && (
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
                             <RefreshCw className="h-5 w-5 text-primary animate-spin" />
                             <span className="text-xs font-black text-primary animate-pulse">{language === 'ar' ? 'جاري البحث...' : 'Searching...'}</span>
                        </div>
                    )}
                </div>
                <div className="flex gap-2 shrink-0 w-full md:w-auto">
                     <Button variant="secondary" onClick={() => { setSearchTerm(""); setExtraFoundOrders([]); }} className="h-14 px-6 gap-2">
                        <RefreshCw className="h-4 w-4" />
                        {language === 'ar' ? 'مسح البحث' : 'Clear'}
                    </Button>
                </div>
            </div>
            
            {duplicatesCount > 1 && (
                <div className="mt-4 p-4 bg-destructive/10 border-2 border-destructive text-destructive rounded-xl flex items-start gap-3 animate-in zoom-in-95 duration-300">
                    <AlertCircle className="h-6 w-6 shrink-0 mt-0.5" />
                    <div className="flex-1">
                        <span className="font-black text-base">
                            {language === 'ar' 
                                ? `تنبيه: تم العثور على ${duplicatesCount} سجلات مكررة تحمل الرقم "${searchTerm}"!` 
                                : `Warning: Found ${duplicatesCount} duplicated records for ID "${searchTerm}"!`}
                        </span>
                        <p className="text-sm mt-1 font-medium">
                            {language === 'ar' 
                                ? "يُنصح بمراجعة السجلات أدناه وتغيير أرقام النسخ المكررة أو حذفها من قائمة الإجراءات." 
                                : "We recommend reviewing the records below and reassigning or deleting duplicates from the actions menu."}
                        </p>
                    </div>
                </div>
            )}
            
            {searchNotFound && searchTerm && !isDeepSearching && (
                <div className="mt-4 p-3 bg-muted text-muted-foreground text-sm text-center rounded-lg font-medium border border-dashed">
                    {language === 'ar' ? 'لم يتم العثور على نتائج مطابقة في السجلات الحالية أو الأرشيف.' : 'No matching results found in current records or archive.'}
                </div>
            )}
        </CardContent>
      </Card>
      
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-start">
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
          </div>
        </div>
        <Card className="lg:col-span-1">
            <CardHeader className="p-4"><CardTitle className="text-sm font-medium">{language === 'ar' ? 'ملخص الحالات' : 'Status Summary'}</CardTitle></CardHeader>
            <CardContent className="p-4">
                <OrdersStatusPieChart data={ordersByStatus} />
            </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <div className="space-y-4">
            <div className="rounded-md border p-4"><div className="space-y-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div></div>
        </div>
      ) : (
        <>
          <OrdersClient 
            data={displayedOrders} 
            columns={columns} 
            statuses={uniqueOrderStatuses} 
            onUpdate={() => {}} 
            governorates={governorates}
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
