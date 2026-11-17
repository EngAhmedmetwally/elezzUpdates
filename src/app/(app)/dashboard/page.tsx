
"use client";

import * as React from "react";
import { DollarSign, Package, Users, BarChart, Filter, RefreshCw, MapPin } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { SalesChart } from "@/components/dashboard/sales-chart";
import { OrdersByStatusChart } from "./orders-by-status-chart";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useLanguage } from "@/components/language-provider";
import { DatePicker } from "@/components/ui/datepicker";
import type { Order, User, OrderItem, OrderStatus, Governorate } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import { PeakTimeChart } from "./peak-time-chart";
import { TopProductsCard } from "./top-products-card";
import { formatCurrency } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDatabase, useMemoFirebase, useUser } from "@/firebase";
import { ref, query, orderByChild, startAt, endAt } from "firebase/database";
import { startOfMonth, endOfMonth } from "date-fns";

const allPossibleStatuses: OrderStatus[] = ["تم التسجيل", "قيد التجهيز", "تم الشحن", "مكتمل", "ملغي", "معلق"];

export default function DashboardPage() {
  const { language } = useLanguage();
  const database = useDatabase();
  const { user } = useUser();
  const isSuperAdmin = user?.email === 'emergency.admin@elezz.com';
  
  // Default to current month
  const [fromDate, setFromDate] = React.useState<Date | undefined>(startOfMonth(new Date()));
  const [toDate, setToDate] = React.useState<Date | undefined>(endOfMonth(new Date()));
  
  const [selectedStatuses, setSelectedStatuses] = React.useState<Set<OrderStatus>>(
      new Set(allPossibleStatuses.filter(s => s !== 'ملغي'))
  );

  // Governorate Filter State
  const [selectedGovId, setSelectedGovId] = React.useState<string>("all");

  const dashboardQuery = useMemoFirebase(() => {
    if (!database || !fromDate || !toDate) return null;
    
    const start = new Date(fromDate);
    start.setHours(0, 0, 0, 0);
    
    const end = new Date(toDate);
    end.setHours(23, 59, 59, 999);
    
    return query(
        ref(database, 'orders'), 
        orderByChild('createdAt'), 
        startAt(start.toISOString()), 
        endAt(end.toISOString())
    );
  }, [database, fromDate, toDate]);

  const { data: rawCachedOrders, isLoading: isLoadingOrders } = useRealtimeCachedCollection<Order>('orders', dashboardQuery);
  const { data: users, isLoading: isLoadingUsers } = useRealtimeCachedCollection<User>('users');
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');

  // Logic: Only Super Admin can change the Governorate filter.
  // Regular Admins and other staff are locked to their assigned governorate.
  React.useEffect(() => {
    if (user && user.governorateId) {
      if (!isSuperAdmin && user.governorateId !== 'all') {
          setSelectedGovId(user.governorateId);
      }
    }
  }, [user, isSuperAdmin]);

  // Filter based on governorate, status, and date range
  const filteredOrders = React.useMemo(() => {
    if (!rawCachedOrders || !user || !fromDate || !toDate) return [];
    
    const fromTime = fromDate.getTime();
    const toTime = new Date(toDate).setHours(23, 59, 59, 999);

    let result = rawCachedOrders.filter(order => {
        if (!order.createdAt) return false;
        const orderTime = new Date(order.createdAt).getTime();
        return orderTime >= fromTime && orderTime <= toTime;
    });

    const isAdminRole = user.role === 'Admin';
    
    // 1. Governorate restriction logic
    if (!isSuperAdmin) {
        if (user.governorateId && user.governorateId !== 'all') {
            // Force filter to user's assigned governorate
            result = result.filter(order => (order.governorateId || "alex") === user.governorateId);
        } else if (selectedGovId !== 'all') {
            // Apply selected filter if they have 'all' access (rare for non-super-admins)
            result = result.filter(order => (order.governorateId || "alex") === selectedGovId);
        }
    } else if (selectedGovId !== 'all') {
        // Super Admin using the UI filter
        result = result.filter(order => (order.governorateId || "alex") === selectedGovId);
    }

    // 2. Personnel visibility logic
    const canSeeAll = user.orderVisibility === 'all' || (user.role === 'Moderator' && user.orderVisibility !== 'own');
    const isBoss = isSuperAdmin || isAdminRole;

    if (!isBoss && !canSeeAll) {
         if (user.role === 'Moderator') {
             result = result.filter(order => order.moderatorId === user.id);
         } else if (user.role === 'Courier') {
             result = result.filter(order => order.courierId === user.id);
         }
    }
    
    return result.sort((a, b) => a.createdAt.localeCompare(a.createdAt));
  }, [rawCachedOrders, user, fromDate, toDate, selectedGovId, isSuperAdmin]);

  const toggleStatus = (status: OrderStatus) => {
    const newSet = new Set(selectedStatuses);
    if (newSet.has(status)) {
        newSet.delete(status);
    } else {
        newSet.add(status);
    }
    setSelectedStatuses(newSet);
  };

  const selectAllStatuses = () => setSelectedStatuses(new Set(allPossibleStatuses));
  const deselectAllStatuses = () => setSelectedStatuses(new Set());

  // KPIs calculation based on selected statuses
  const revenueOrders = React.useMemo(() => {
    return filteredOrders.filter(order => selectedStatuses.has(order.status));
  }, [filteredOrders, selectedStatuses]);

  const totalSales = revenueOrders.reduce((acc, order) => acc + (order.total || 0), 0);
  const totalOrdersCount = revenueOrders.length;
  const avgOrderValue = totalOrdersCount > 0 ? totalSales / totalOrdersCount : 0;
  const activeUsersCount = users ? users.filter(u => u.status === 'نشط').length : 0;

  // Charts processing...
  const ordersByStatus = React.useMemo(() => {
    const counts = (filteredOrders || []).reduce((acc, order) => {
        if(order.status) acc[order.status] = (acc[order.status] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [filteredOrders]);

  const salesByMonth = React.useMemo(() => {
      const map = revenueOrders.reduce((acc, order) => {
          if (!order.createdAt) return acc;
          const date = new Date(order.createdAt);
          const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          const displayLabel = date.toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US', { month: 'long', year: 'numeric' });
          
          const current = acc.get(monthKey) || { label: displayLabel, sales: 0 };
          current.sales += (order.total || 0);
          acc.set(monthKey, current);
          return acc;
      }, new Map<string, { label: string, sales: number }>());
      
      return Array.from(map.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([_, data]) => ({ month: data.label, sales: data.sales }));
  }, [revenueOrders, language]);

  const topModerators = React.useMemo(() => {
    if (!users || !filteredOrders) return [];
    const counts = filteredOrders.reduce((acc, order) => {
        if(order.moderatorId) acc[order.moderatorId] = (acc[order.moderatorId] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);
    return users.filter(u => u.role === 'Moderator')
      .map(m => ({ ...m, orderCount: counts[m.id] || 0 }))
      .filter(m => m.orderCount > 0)
      .sort((a, b) => b.orderCount - a.orderCount).slice(0, 5);
  }, [users, filteredOrders]);
  
  const peakTimeData = React.useMemo(() => {
    const hours = Array(24).fill(0);
    filteredOrders.forEach(order => {
        if (order.createdAt) {
            const hour = new Date(order.createdAt).getHours();
            hours[hour]++;
        }
    });
    return hours.map((count, index) => ({ hour: `${index}:00`, orders: count }));
  }, [filteredOrders]);

  const topProducts = React.useMemo(() => {
    const counts = revenueOrders.reduce((acc, order) => {
        const items: OrderItem[] = Array.isArray(order.items) ? order.items : Object.values(order.items || {});
        items.forEach(i => { if (i.productName) acc[i.productName] = (acc[i.productName] || 0) + i.quantity; });
        return acc;
    }, {} as Record<string, number>);
    return Object.entries(counts).map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  }, [revenueOrders]);


  if (isLoadingOrders || isLoadingUsers) {
    return (
        <div className="space-y-8">
            <PageHeader title={language === 'ar' ? 'متابعه الاعمال' : 'Business Overview'} showBackButton={false} />
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"><Skeleton className="h-28"/><Skeleton className="h-28"/><Skeleton className="h-28"/><Skeleton className="h-28"/></div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8"><Skeleton className="h-[350px]"/><Skeleton className="h-[350px]"/></div>
        </div>
    );
  }

  // Filter is disabled for anyone who isn't the Super Admin
  const isGovFilterDisabled = !isSuperAdmin;

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'متابعه الاعمال' : 'Business Overview'} showBackButton={false} />

      <div className="flex flex-wrap items-center gap-4">
        {/* Governorate Filter - Restricted Access */}
        <div className="w-full sm:w-64">
           <div className="flex items-center gap-2 mb-1">
             <MapPin className="h-4 w-4 text-muted-foreground" />
             <span className="text-xs font-medium">{language === 'ar' ? 'المحافظة / الفرع' : 'Governorate / Branch'}</span>
           </div>
           <Select 
              value={selectedGovId} 
              onValueChange={setSelectedGovId}
              disabled={isGovFilterDisabled}
           >
              <SelectTrigger className={isGovFilterDisabled ? "bg-muted/50 opacity-80" : ""}>
                <SelectValue placeholder={language === 'ar' ? 'كل المحافظات' : 'All Governorates'} />
              </SelectTrigger>
              <SelectContent>
                 <SelectItem value="all">{language === 'ar' ? 'كل المحافظات' : 'All Governorates'}</SelectItem>
                 {governorates?.map(gov => (
                   <SelectItem key={gov.id} value={gov.id}>{gov.name}</SelectItem>
                 ))}
              </SelectContent>
           </Select>
        </div>

        <div className="w-full sm:w-auto">
            <div className="mb-1 h-4" />
            <DatePicker date={fromDate} onDateChange={setFromDate} placeholder={language === 'ar' ? 'من تاريخ' : 'From date'} />
        </div>
        <div className="w-full sm:w-auto">
            <div className="mb-1 h-4" />
            <DatePicker date={toDate} onDateChange={setToDate} placeholder={language === 'ar' ? 'إلى تاريخ' : 'To date'} />
        </div>
        
        <div className="flex flex-wrap items-end gap-4">
          <Popover>
              <PopoverTrigger asChild>
                  <Button variant="outline" className="h-10 border-dashed">
                      <Filter className="me-2 h-4 w-4" />
                      {language === 'ar' ? 'فلتر الحالات' : 'Status Filter'}
                      {selectedStatuses.size < allPossibleStatuses.length && (
                          <span className="ms-2 bg-primary text-primary-foreground rounded-full w-5 h-5 text-[10px] flex items-center justify-center">
                              {selectedStatuses.size}
                          </span>
                      )}
                  </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-4" align="start">
                  <div className="space-y-4 text-start">
                      <div className="flex items-center justify-between">
                          <h4 className="font-medium text-sm">{language === 'ar' ? 'اختر الحالات' : 'Select statuses'}</h4>
                          <div className="flex gap-2">
                              <Button variant="link" className="h-auto p-0 text-[10px]" onClick={selectAllStatuses}>
                                  {language === 'ar' ? 'الكل' : 'All'}
                              </Button>
                              <Button variant="link" className="h-auto p-0 text-[10px] text-destructive" onClick={deselectAllStatuses}>
                                  {language === 'ar' ? 'إلغاء' : 'None'}
                              </Button>
                          </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                          {allPossibleStatuses.map((s) => (
                              <div key={s} className="flex items-center space-x-2 rtl:space-x-reverse p-1 rounded hover:bg-muted/50 transition-colors">
                                  <Checkbox id={`s-${s}`} checked={selectedStatuses.has(s)} onCheckedChange={() => toggleStatus(s)}/>
                                  <Label htmlFor={`s-${s}`} className="text-xs flex-1 cursor-pointer">{s}</Label>
                              </div>
                          ))}
                      </div>
                  </div>
              </PopoverContent>
          </Popover>

          <Button variant="ghost" size="icon" onClick={() => { setFromDate(startOfMonth(new Date())); setToDate(endOfMonth(new Date())); if(isSuperAdmin) setSelectedGovId('all'); }} title={language === 'ar' ? 'إعادة تعيين' : 'Reset'}>
              <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KpiCard title={language === 'ar' ? 'إجمالي الإيرادات' : 'Total Revenue'} value={formatCurrency(totalSales, language)} icon={<DollarSign className="h-4 w-4" />}/>
        <KpiCard title={language === 'ar' ? 'الطلبات' : 'Orders'} value={`${totalOrdersCount}`} icon={<Package className="h-4 w-4" />}/>
        <KpiCard title={language === 'ar' ? 'متوسط الطلب' : 'Avg. Order'} value={formatCurrency(avgOrderValue, language)} icon={<BarChart className="h-4 w-4" />}/>
        <KpiCard title={language === 'ar' ? 'المستخدمون' : 'Active Users'} value={`+${activeUsersCount}`} icon={<Users className="h-4 w-4" />}/>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <SalesChart data={salesByMonth} />
        <OrdersByStatusChart data={ordersByStatus} />
        <PeakTimeChart data={peakTimeData} />
        
        <Card>
            <CardHeader><CardTitle>{language === 'ar' ? 'أفضل الوسطاء' : 'Top Moderators'}</CardTitle></CardHeader>
            <CardContent>
                <div className="space-y-6">
                    {topModerators.map((u) => (
                        <div key={u.id} className="flex items-center">
                            <Avatar className="h-9 w-9">
                                <AvatarImage src={u.avatarUrl}/>
                                <AvatarFallback>{u.name.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <div className="ms-4 text-start">
                                <p className="text-sm font-medium">{u.name}</p>
                                <p className="text-xs text-muted-foreground">@{u.username}</p>
                            </div>
                            <div className="ms-auto font-medium text-sm">
                                {u.orderCount} {language === 'ar' ? 'طلب' : 'orders'}
                            </div>
                        </div>
                    ))}
                    {topModerators.length === 0 && (
                        <p className="text-sm text-muted-foreground text-center py-8">
                            {language === 'ar' ? 'لا يوجد بيانات للوسطاء' : 'No moderator data'}
                        </p>
                    )}
                </div>
            </CardContent>
        </Card>

        <div className="lg:col-span-2">
            <TopProductsCard data={topProducts} />
        </div>
      </div>
    </div>
  );
}
