
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/components/language-provider";
import { DatePicker } from "@/components/ui/datepicker";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { Order, StatusHistoryItem, Governorate } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { StaffPerformanceChart } from "../components/staff-performance-chart";
import { format, subDays } from "date-fns";
import { formatCurrency } from "@/lib/utils";
import { useUser } from "@/firebase";
import { MapPin } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type CancelledOrderInfo = {
  orderId: string;
  orderTotal: number;
  customerName: string;
  moderatorName: string;
  cancelledAt: string;
  cancelledBy: string;
  cancellationNotes: string;
};

export default function CancelledOrdersReportPage() {
  const { language } = useLanguage();
  const { user } = useUser();
  const isSuperAdmin = user?.email === 'emergency.admin@elezz.com';

  const [fromDate, setFromDate] = React.useState<Date | undefined>(subDays(new Date(), 7));
  const [toDate, setToDate] = React.useState<Date | undefined>(new Date());
  const [selectedGovId, setSelectedGovId] = React.useState<string>("all");
  
  const { data: allOrders, isLoading } = useRealtimeCachedCollection<Order>('orders');
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');

  React.useEffect(() => {
    if (user && user.governorateId && !isSuperAdmin && user.governorateId !== 'all') {
        setSelectedGovId(user.governorateId);
    }
  }, [user, isSuperAdmin]);

  const cancelledOrdersInfo: CancelledOrderInfo[] = React.useMemo(() => {
    if (!allOrders || !fromDate || !toDate) return [];
    
    const from = fromDate.getTime();
    const to = toDate.getTime() + (24 * 60 * 60 * 1000);

    const ordersInDateRange = allOrders.filter(order => {
        if (order.status !== 'ملغي') return false;

        // Governorate filter
        const orderGov = order.governorateId || "alex";
        if (selectedGovId !== 'all' && orderGov !== selectedGovId) return false;
        
        const historyArray = order.statusHistory ? Object.values(order.statusHistory) : [];
        const cancelledEvents = historyArray
            .filter(h => h.status === 'ملغي')
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        
        const lastCancelledEvent = cancelledEvents[0];
        if (!lastCancelledEvent || !lastCancelledEvent.createdAt) return false;
        
        const cancelledDate = new Date(lastCancelledEvent.createdAt).getTime();
        return cancelledDate >= from && cancelledDate <= to;
    });

    return ordersInDateRange.map(order => {
        const historyArray = Object.values(order.statusHistory);
        const cancelledEvents = historyArray
            .filter(h => h.status === 'ملغي')
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        const lastCancelledEvent = cancelledEvents[0];
        
        return {
            orderId: order.id,
            orderTotal: order.total,
            customerName: order.customerName,
            moderatorName: order.moderatorName,
            cancelledAt: lastCancelledEvent?.createdAt ? format(new Date(lastCancelledEvent.createdAt), "PPP p") : '-',
            cancelledBy: lastCancelledEvent?.userName || 'N/A',
            cancellationNotes: lastCancelledEvent?.notes || '-',
        };
    }).sort((a, b) => new Date(b.cancelledAt).getTime() - new Date(a.cancelledAt).getTime());

  }, [allOrders, fromDate, toDate, selectedGovId]);

  const totalCancelledValue = cancelledOrdersInfo.reduce((acc, order) => acc + order.orderTotal, 0);

  const cancellationsByModerator = React.useMemo(() => {
    const moderatorMap = new Map<string, number>();
    cancelledOrdersInfo.forEach(order => {
        if (order.moderatorName) {
            moderatorMap.set(order.moderatorName, (moderatorMap.get(order.moderatorName) || 0) + 1);
        }
    });
    return Array.from(moderatorMap.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
  }, [cancelledOrdersInfo]);

  const isGovFilterDisabled = !isSuperAdmin;

  if (isLoading) {
    return (
      <div className="space-y-8 p-4 md:p-0">
        <PageHeader title={language === 'ar' ? 'تقرير الطلبات الملغاة' : 'Cancelled Orders Report'} />
        <Skeleton className="h-10 w-full max-w-sm" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'تقرير الطلبات الملغاة' : 'Cancelled Orders Report'} />
      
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

      <div className="grid md:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">{language === 'ar' ? 'إجمالي الطلبات الملغاة' : 'Total Cancelled Orders'}</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-bold">{cancelledOrdersInfo.length}</div>
            </CardContent>
        </Card>
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">{language === 'ar' ? 'إجمالي القيمة الملغاة' : 'Total Cancelled Value'}</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-3xl font-bold">{formatCurrency(totalCancelledValue, language)}</div>
            </CardContent>
        </Card>
      </div>
      
       <Card>
        <CardHeader>
          <CardTitle>{language === 'ar' ? 'الطلبات الملغاة حسب الوسيط' : 'Cancellations by Moderator'}</CardTitle>
        </CardHeader>
        <CardContent>
          <StaffPerformanceChart 
            data={cancellationsByModerator} 
            barDataKey="cancellations"
            barLabel={language === 'ar' ? 'طلبات ملغاة' : 'Cancelled Orders'}
          />
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader>
          <CardTitle>{language === 'ar' ? 'تفاصيل الطلبات الملغاة' : 'Cancelled Order Details'}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{language === 'ar' ? 'رقم الطلب' : 'Order ID'}</TableHead>
                <TableHead>{language === 'ar' ? 'تاريخ الإلغاء' : 'Cancelled At'}</TableHead>
                <TableHead>{language === 'ar' ? 'العميل' : 'Customer'}</TableHead>
                <TableHead>{language === 'ar' ? 'الوسيط' : 'Moderator'}</TableHead>
                <TableHead>{language === 'ar' ? 'تم الإلغاء بواسطة' : 'Cancelled By'}</TableHead>
                <TableHead>{language === 'ar' ? 'ملاحظات' : 'Notes'}</TableHead>
                <TableHead className="text-end">{language === 'ar' ? 'الإجمالي' : 'Total'}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cancelledOrdersInfo.map((order) => (
                <TableRow key={order.orderId}>
                  <TableCell className="font-medium">{order.orderId}</TableCell>
                  <TableCell>{order.cancelledAt}</TableCell>
                  <TableCell>{order.customerName}</TableCell>
                  <TableCell>{order.moderatorName}</TableCell>
                  <TableCell>{order.cancelledBy}</TableCell>
                  <TableCell className="max-w-xs truncate">{order.cancellationNotes}</TableCell>
                  <TableCell className="text-end">{formatCurrency(order.orderTotal, language)}</TableCell>
                </TableRow>
              ))}
              {cancelledOrdersInfo.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center">
                    {language === 'ar' ? 'لا توجد بيانات للعرض.' : 'No data to display.'}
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
