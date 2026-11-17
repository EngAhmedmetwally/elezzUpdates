
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/components/language-provider";
import { DatePicker } from "@/components/ui/datepicker";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { Order, AdType, Governorate } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";
import { StaffPerformanceChart } from "../components/staff-performance-chart";
import { subDays } from "date-fns";
import { Megaphone, TrendingUp, Package, MapPin } from "lucide-react";
import { useUser } from "@/firebase";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function AdTypesReportPage() {
  const { language } = useLanguage();
  const { user } = useUser();
  const isSuperAdmin = user?.email === 'emergency.admin@elezz.com';

  const [fromDate, setFromDate] = React.useState<Date | undefined>(subDays(new Date(), 30));
  const [toDate, setToDate] = React.useState<Date | undefined>(new Date());
  const [selectedGovId, setSelectedGovId] = React.useState<string>("all");
  
  const { data: allOrders, isLoading: isLoadingOrders } = useRealtimeCachedCollection<Order>('orders');
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');

  // Lock filter for non-super admins
  React.useEffect(() => {
    if (user && user.governorateId && !isSuperAdmin && user.governorateId !== 'all') {
        setSelectedGovId(user.governorateId);
    }
  }, [user, isSuperAdmin]);

  const reportData = React.useMemo(() => {
    if (!allOrders || !fromDate || !toDate) return [];
    
    const from = fromDate.getTime();
    const to = toDate.getTime() + (24 * 60 * 60 * 1000);

    const statsMap = new Map<string, { count: number; total: number }>();

    allOrders.forEach(order => {
        if (!order.createdAt || order.status === 'ملغي') return;
        
        // Governorate Filter
        const orderGov = order.governorateId || "alex";
        if (selectedGovId !== 'all' && orderGov !== selectedGovId) return;

        const orderTime = new Date(order.createdAt).getTime();
        if (orderTime >= from && orderTime <= to) {
            const adType = order.adTypeName || (language === 'ar' ? 'غير محدد' : 'Unspecified');
            const stats = statsMap.get(adType) || { count: 0, total: 0 };
            stats.count += 1;
            stats.total += (order.total || 0);
            statsMap.set(adType, stats);
        }
    });

    return Array.from(statsMap.entries()).map(([name, stats]) => ({
        name,
        count: stats.count,
        revenue: stats.total
    })).sort((a, b) => b.revenue - a.revenue);
  }, [allOrders, fromDate, toDate, language, selectedGovId]);

  const totalRevenue = reportData.reduce((acc, curr) => acc + curr.revenue, 0);
  const totalOrders = reportData.reduce((acc, curr) => acc + curr.count, 0);

  const chartDataRevenue = reportData.map(d => ({ name: d.name, value: d.revenue }));
  const chartDataCount = reportData.map(d => ({ name: d.name, value: d.count }));

  const isLoading = isLoadingOrders;
  const isGovFilterDisabled = !isSuperAdmin;

  if (isLoading) {
    return (
      <div className="space-y-8">
        <PageHeader title={language === 'ar' ? 'تقرير أداء الإعلانات' : 'Ad Performance Report'} />
        <div className="grid md:grid-cols-2 gap-4"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'تقرير أداء الإعلانات' : 'Ad Performance Report'} />
      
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

      <div className="grid md:grid-cols-2 gap-4 text-start">
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-primary" />
                    {language === 'ar' ? 'إجمالي إيرادات الفترة' : 'Total Revenue'}
                </CardTitle>
            </CardHeader>
            <CardContent><div className="text-3xl font-bold">{formatCurrency(totalRevenue, language)}</div></CardContent>
        </Card>
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" />
                    {language === 'ar' ? 'إجمالي الطلبات' : 'Total Orders'}
                </CardTitle>
            </CardHeader>
            <CardContent><div className="text-3xl font-bold">{totalOrders.toLocaleString()}</div></CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <Card>
              <CardHeader><CardTitle>{language === 'ar' ? 'الإيرادات حسب المصدر' : 'Revenue by Ad Source'}</CardTitle></CardHeader>
              <CardContent>
                  <StaffPerformanceChart 
                    data={chartDataRevenue} 
                    barLabel={language === 'ar' ? 'الإيراد' : 'Revenue'}
                    formatter={(val) => formatCurrency(val, language)}
                  />
              </CardContent>
          </Card>
          <Card>
              <CardHeader><CardTitle>{language === 'ar' ? 'عدد الطلبات حسب المصدر' : 'Orders by Ad Source'}</CardTitle></CardHeader>
              <CardContent>
                  <StaffPerformanceChart 
                    data={chartDataCount} 
                    barLabel={language === 'ar' ? 'الطلبات' : 'Orders'}
                  />
              </CardContent>
          </Card>
      </div>

      <Card>
        <CardHeader>
            <CardTitle>{language === 'ar' ? 'تفاصيل أداء القنوات الإعلانية' : 'Channel Performance Details'}</CardTitle>
            <CardDescription>{language === 'ar' ? 'مقارنة دقيقة بين مصادر الطلبات' : 'Detailed comparison of order sources'}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-start">{language === 'ar' ? 'مصدر الإعلان' : 'Ad Source'}</TableHead>
                <TableHead className="text-center">{language === 'ar' ? 'عدد الطلبات' : 'Order Count'}</TableHead>
                <TableHead className="text-end">{language === 'ar' ? 'إجمالي الإيرادات' : 'Total Revenue'}</TableHead>
                <TableHead className="text-end">{language === 'ar' ? 'متوسط الطلب' : 'Avg. Order Value'}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reportData.map((row) => (
                <TableRow key={row.name}>
                  <TableCell className="font-medium text-start">
                      <div className="flex items-center gap-2">
                          <Megaphone className="h-3 w-3 text-muted-foreground" />
                          {row.name}
                      </div>
                  </TableCell>
                  <TableCell className="text-center">{row.count}</TableCell>
                  <TableCell className="text-end font-bold text-primary">{formatCurrency(row.revenue, language)}</TableCell>
                  <TableCell className="text-end">{formatCurrency(row.count > 0 ? row.revenue / row.count : 0, language)}</TableCell>
                </TableRow>
              ))}
              {reportData.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                    {language === 'ar' ? 'لا توجد بيانات لهذه الفترة.' : 'No data for this period.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
