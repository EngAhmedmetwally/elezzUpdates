
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/components/language-provider";
import { DatePicker } from "@/components/ui/datepicker";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { Order, User, Commission, OrderStatus, Adjustment, Governorate } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { StaffPerformanceChart } from "../components/staff-performance-chart";
import { formatCurrency } from "@/lib/utils";
import { StaffActivityChart } from "../components/staff-activity-chart";
import { subDays } from "date-fns";
import { useUser } from "@/firebase";
import { MapPin } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const statusOrder: OrderStatus[] = ["تم التسجيل", "قيد التجهيز", "تم الشحن", "معلق", "مكتمل", "ملغي"];

export default function StaffReportPage() {
  const { language } = useLanguage();
  const { user: authUser } = useUser();
  const isSuperAdmin = authUser?.email === 'emergency.admin@elezz.com';
  
  // Default to last 7 days
  const [fromDate, setFromDate] = React.useState<Date | undefined>(subDays(new Date(), 7));
  const [toDate, setToDate] = React.useState<Date | undefined>(new Date());
  const [selectedGovId, setSelectedGovId] = React.useState<string>("all");
  
  const { data: allOrders, isLoading: isLoadingOrders } = useRealtimeCachedCollection<Order>('orders');
  const { data: usersData, isLoading: isLoadingUsers } = useRealtimeCachedCollection<User>('users');
  const { data: commissionsData, isLoading: isLoadingCommissions } = useRealtimeCachedCollection<Commission>('commissions');
  const { data: adjustmentsData, isLoading: isLoadingAdjustments } = useRealtimeCachedCollection<Adjustment>('adjustments');
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');

  React.useEffect(() => {
    if (authUser && authUser.governorateId && !isSuperAdmin && authUser.governorateId !== 'all') {
        setSelectedGovId(authUser.governorateId);
    }
  }, [authUser, isSuperAdmin]);

  const filteredOrders = React.useMemo(() => {
    if (!allOrders || !fromDate || !toDate) return [];
    const from = fromDate.getTime();
    const to = new Date(toDate).setHours(23, 59, 59, 999);

    return allOrders.filter(order => {
        if (!order.createdAt) return false;
        
        // Governorate Filter (Order Level)
        const orderGov = order.governorateId || "alex";
        if (selectedGovId !== 'all' && orderGov !== selectedGovId) return false;

        const orderTime = new Date(order.createdAt).getTime();
        return orderTime >= from && orderTime <= to;
    });
  }, [allOrders, fromDate, toDate, selectedGovId]);

  const topModeratorsByOrders = React.useMemo(() => {
    if (!filteredOrders) return [];
    const moderatorStats = new Map<string, { name: string; count: number }>();
    filteredOrders.forEach(order => {
      if (order.moderatorId && order.moderatorName) {
        const stats = moderatorStats.get(order.moderatorId) || { name: order.moderatorName, count: 0 };
        stats.count++;
        moderatorStats.set(order.moderatorId, stats);
      }
    });
    return Array.from(moderatorStats.values())
        .map(mod => ({ name: mod.name, value: mod.count }))
        .sort((a, b) => b.value - a.value);
  }, [filteredOrders]);

  const topEarners = React.useMemo(() => {
     if (!usersData || !fromDate || !toDate) return [];
     const from = fromDate.getTime();
     const to = new Date(toDate).setHours(23, 59, 59, 999);
     
     // Filter users first
     const filteredUsers = usersData.filter(u => {
         const userGov = u.governorateId || "alex";
         return selectedGovId === 'all' || userGov === selectedGovId;
     });
     const validUserIds = new Set(filteredUsers.map(u => u.id));

     const commissionSums = (commissionsData || []).filter(c => {
         if (!c.calculationDate) return false;
         const cDate = new Date(c.calculationDate).getTime();
         return cDate >= from && cDate <= to && validUserIds.has(c.userId);
     }).reduce((acc, c) => {
         acc[c.userId] = (acc[c.userId] || 0) + c.amount;
         return acc;
     }, {} as Record<string, number>);

     const adjustmentSums = (adjustmentsData || []).filter(a => {
         const aDate = new Date(a.date).getTime();
         return aDate >= from && aDate <= to && validUserIds.has(a.userId);
     }).reduce((acc, a) => {
         const value = a.type === 'bonus' ? a.amount : -a.amount;
         acc[a.userId] = (acc[a.userId] || 0) + value;
         return acc;
     }, {} as Record<string, number>);

     const combinedUserIds = new Set([
         ...Object.keys(commissionSums),
         ...Object.keys(adjustmentSums)
     ]);

     const userMap = new Map(filteredUsers.map(u => [u.id, u]));

     return Array.from(combinedUserIds)
        .map(userId => {
            const user = userMap.get(userId);
            if (!user) return null;
            const name = user.name;
            const comm = commissionSums[userId] || 0;
            const adj = adjustmentSums[userId] || 0;
            return { 
                name, 
                value: comm + adj,
                commissions: comm,
                adjustments: adj
            };
        })
        .filter((u): u is NonNullable<typeof u> => u !== null)
        .sort((a, b) => b.value - a.value);
  }, [usersData, commissionsData, adjustmentsData, fromDate, toDate, selectedGovId]);
  
   const staffActivity = React.useMemo(() => {
    if (!filteredOrders || !usersData) return [];

    const activityMap = new Map<string, { name: string, actions: Record<OrderStatus, number> }>();

    usersData.forEach(user => {
      // Filter staff list by governorate
      const userGov = user.governorateId || "alex";
      if (selectedGovId !== 'all' && userGov !== selectedGovId) return;

      activityMap.set(user.id, {
        name: user.name,
        actions: statusOrder.reduce((acc, status) => ({ ...acc, [status]: 0 }), {} as Record<OrderStatus, number>)
      });
    });

    filteredOrders.forEach(order => {
      if (order.statusHistory) {
        Object.values(order.statusHistory).forEach(historyItem => {
          if (activityMap.has(historyItem.userId)) {
            const userActivity = activityMap.get(historyItem.userId)!;
            userActivity.actions[historyItem.status]++;
          }
        });
      }
    });

    return Array.from(activityMap.values())
        .filter(user => Object.values(user.actions).some(count => count > 0));

  }, [filteredOrders, usersData, selectedGovId]);

  const isLoading = isLoadingOrders || isLoadingUsers || isLoadingCommissions || isLoadingAdjustments;
  const isGovFilterDisabled = !isSuperAdmin;

  if (isLoading) {
    return (
      <div className="p-4 md:p-8 space-y-8">
        <PageHeader title={language === 'ar' ? 'تقرير أداء الموظفين' : 'Staff Performance Report'} />
        <Skeleton className="h-10 w-full max-w-sm" />
        <Skeleton className="h-[450px] w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-8 p-4 md:p-0">
      <PageHeader title={language === 'ar' ? 'تقرير أداء الموظفين' : 'Staff Performance Report'} />
      
      <div className="flex flex-wrap items-center gap-4">
        {/* Governorate Filter */}
        <div className="w-full sm:w-64">
           <div className="flex items-center gap-2 mb-1">
             <MapPin className="h-4 w-4 text-muted-foreground" />
             <span className="text-xs font-medium">{language === 'ar' ? 'المحافظة' : 'Governorate'}</span>
           </div>
           <Select value={selectedGovId} onValueChange={setSelectedGovId} disabled={isGovFilterDisabled}>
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
          <div className="mb-1 h-5" />
          <DatePicker date={fromDate} onDateChange={setFromDate} placeholder={language === 'ar' ? 'من تاريخ' : 'From date'} />
        </div>
        <div className="w-full sm:w-auto">
          <div className="mb-1 h-5" />
          <DatePicker date={toDate} onDateChange={setToDate} placeholder={language === 'ar' ? 'إلى تاريخ' : 'To date'} />
        </div>
      </div>

       <div className="overflow-hidden">
          <StaffActivityChart data={staffActivity} />
       </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <Card className="min-w-0">
              <CardHeader>
                  <CardTitle>{language === 'ar' ? 'أفضل الوسطاء' : 'Top Moderators'}</CardTitle>
                  <CardDescription>{language === 'ar' ? '(حسب عدد الطلبات)' : '(by Orders)'}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                  <StaffPerformanceChart data={topModeratorsByOrders} barLabel={language === 'ar' ? 'طلبات' : 'Orders'} layout="columns"/>
                  <div className="overflow-x-auto rounded-lg border">
                    <Table>
                        <TableHeader><TableRow><TableHead className="text-start">{language === 'ar' ? 'الوسيط' : 'Moderator'}</TableHead><TableHead className="text-end">{language === 'ar' ? 'عدد الطلبات' : 'Count'}</TableHead></TableRow></TableHeader>
                        <TableBody>
                            {topModeratorsByOrders.map((item) => (
                                <TableRow key={item.name}><TableCell className="text-start font-medium">{item.name}</TableCell><TableCell className="text-end">{item.value}</TableCell></TableRow>
                            ))}
                        </TableBody>
                    </Table>
                  </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                  <CardTitle>{language === 'ar' ? 'صافي الأرباح' : 'Net Earnings'}</CardTitle>
                  <CardDescription>{language === 'ar' ? '(عمولات + مكافآت - خصومات)' : '(Net Pay)'}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                  <StaffPerformanceChart data={topEarners} barLabel={language === 'ar' ? 'صافي الربح' : 'Net Profit'} formatter={(val) => formatCurrency(val, language)} layout="columns"/>
                  <div className="overflow-x-auto rounded-lg border">
                    <Table>
                        <TableHeader><TableRow><TableHead className="text-start">{language === 'ar' ? 'الموظف' : 'Staff'}</TableHead><TableHead className="text-end">{language === 'ar' ? 'العمولات' : 'Comm.'}</TableHead><TableHead className="text-end">{language === 'ar' ? 'التسويات' : 'Adj.'}</TableHead><TableHead className="text-end font-bold">{language === 'ar' ? 'إجمالي الدخل' : 'Net Income'}</TableHead></TableRow></TableHeader>
                        <TableBody>
                            {topEarners.map((item) => (
                                <TableRow key={item.name}>
                                    <TableCell className="text-start font-medium">{item.name}</TableCell>
                                    <TableCell className="text-end">{formatCurrency(item.commissions, language)}</TableCell>
                                    <TableCell className="text-end">{formatCurrency(item.adjustments, language)}</TableCell>
                                    <TableCell className="text-end font-bold text-primary">{formatCurrency(item.value, language)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                  </div>
              </CardContent>
            </Card>
        </div>
    </div>
  );
}
