
"use client";

import * as React from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLanguage } from "@/components/language-provider";
import { DatePicker } from "@/components/ui/datepicker"
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { User, Adjustment, Governorate } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";
import { StaffPerformanceChart } from "../components/staff-performance-chart";
import { Badge } from "@/components/ui/badge";
import { subDays } from "date-fns";
import { useUser } from "@/firebase";
import { MapPin } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function AdjustmentsReportPage() {
    const { language } = useLanguage();
    const { user: authUser } = useUser();
    const isSuperAdmin = authUser?.email === 'emergency.admin@elezz.com';

    // Default to last 7 days
    const [fromDate, setFromDate] = React.useState<Date | undefined>(subDays(new Date(), 7));
    const [toDate, setToDate] = React.useState<Date | undefined>(new Date());
    const [selectedGovId, setSelectedGovId] = React.useState<string>("all");

    const { data: usersData, isLoading: isLoadingUsers } = useRealtimeCachedCollection<User>('users');
    const { data: adjustmentsData, isLoading: isLoadingAdjustments } = useRealtimeCachedCollection<Adjustment>('adjustments');
    const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');

    React.useEffect(() => {
        if (authUser && authUser.governorateId && !isSuperAdmin && authUser.governorateId !== 'all') {
            setSelectedGovId(authUser.governorateId);
        }
    }, [authUser, isSuperAdmin]);

    const { reportData, filteredAdjustments } = React.useMemo(() => {
        if (!usersData || !adjustmentsData) return { reportData: [], filteredAdjustments: [] };

        const from = fromDate ? new Date(fromDate).setHours(0, 0, 0, 0) : 0;
        const to = toDate ? new Date(toDate).setHours(23, 59, 59, 999) : Infinity;

        // Filter users by governorate
        const validUsers = usersData.filter(user => {
            const userGov = user.governorateId || "alex";
            return selectedGovId === 'all' || userGov === selectedGovId;
        });
        const validUserIds = new Set(validUsers.map(u => u.id));

        const filtered = adjustmentsData.filter(a => {
            const aTime = new Date(a.date).getTime();
            const inRange = aTime >= from && aTime <= to;
            return inRange && validUserIds.has(a.userId);
        });

        const data = validUsers
            .filter(user => user.role !== 'Admin')
            .map(user => {
                const userAdjustments = filtered.filter(a => a.userId === user.id);
                const bonuses = userAdjustments.filter(a => a.type === 'bonus').reduce((sum, a) => sum + a.amount, 0);
                const discounts = userAdjustments.filter(a => a.type === 'discount').reduce((sum, a) => sum + a.amount, 0);

                return {
                    id: user.id,
                    name: user.name,
                    bonuses: bonuses,
                    discounts: discounts,
                    netBalance: bonuses - discounts
                };
            })
            .filter(row => row.bonuses !== 0 || row.discounts !== 0)
            .sort((a, b) => b.netBalance - a.netBalance);

        return { reportData: data, filteredAdjustments: filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()) };
    }, [usersData, adjustmentsData, fromDate, toDate, selectedGovId]);

    const totalBonuses = reportData.reduce((acc, curr) => acc + curr.bonuses, 0);
    const totalDiscounts = reportData.reduce((acc, curr) => acc + curr.discounts, 0);

    const chartData = reportData.map(d => ({ name: d.name, value: d.netBalance }));
    const isLoading = isLoadingUsers || isLoadingAdjustments;
    const isGovFilterDisabled = !isSuperAdmin;

    if (isLoading) {
      return (
        <div className="space-y-8">
          <PageHeader title={language === 'ar' ? 'تقرير الخصومات والمكافآت' : 'Bonuses & Discounts Report'} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
          </div>
          <Skeleton className="h-[400px] w-full" />
        </div>
      )
    }

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'تقرير الخصومات والمكافآت' : 'Bonuses & Discounts Report'} />
      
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
            <DatePicker date={fromDate} onDateChange={setFromDate} placeholder={language === 'ar' ? 'من تاريخ' : 'From Date'} />
        </div>
        <div className="w-full sm:w-auto">
            <div className="mb-1 h-5" />
            <DatePicker date={toDate} onDateChange={setToDate} placeholder={language === 'ar' ? 'إلى تاريخ' : 'To Date'} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
              <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-green-600">{language === 'ar' ? 'إجمالي المكافآت' : 'Total Bonuses'}</CardTitle>
              </CardHeader>
              <CardContent>
                  <div className="text-2xl font-bold">{formatCurrency(totalBonuses, language)}</div>
              </CardContent>
          </Card>
          <Card>
              <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-red-600">{language === 'ar' ? 'إجمالي الخصومات' : 'Total Discounts'}</CardTitle>
              </CardHeader>
              <CardContent>
                  <div className="text-2xl font-bold">{formatCurrency(totalDiscounts, language)}</div>
              </CardContent>
          </Card>
      </div>

      <Card>
          <CardHeader>
              <CardTitle>{language === 'ar' ? 'صافي التسويات حسب الموظف' : 'Net Balance per Staff'}</CardTitle>
          </CardHeader>
          <CardContent>
              <StaffPerformanceChart 
                data={chartData} 
                barDataKey="balance"
                barLabel={language === 'ar' ? 'الرصيد' : 'Balance'}
                formatter={(val) => formatCurrency(val, language)}
              />
          </CardContent>
      </Card>

      <Card>
        <CardHeader>
            <CardTitle>{language === 'ar' ? 'ملخص مستحقات الموظفين (تسويات فقط)' : 'Staff Adjustment Summary'}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
              <TableHeader>
                  <TableRow>
                  <TableHead className="text-start">{language === 'ar' ? 'الموظف' : 'Staff'}</TableHead>
                  <TableHead className="text-end text-green-600">{language === 'ar' ? 'إجمالي المكافآت' : 'Total Bonuses'}</TableHead>
                  <TableHead className="text-end text-red-600">{language === 'ar' ? 'إجمالي الخصومات' : 'Total Discounts'}</TableHead>
                  <TableHead className="text-end font-bold">{language === 'ar' ? 'صافي الرصيد' : 'Net Balance'}</TableHead>
                  </TableRow>
              </TableHeader>
              <TableBody>
                  {reportData.map((row) => (
                  <TableRow key={row.id}>
                      <TableCell className="font-medium text-start">{row.name}</TableCell>
                      <TableCell className="text-end text-green-600">+{formatCurrency(row.bonuses, language)}</TableCell>
                      <TableCell className="text-end text-red-600">-{formatCurrency(row.discounts, language)}</TableCell>
                      <TableCell className={`text-end font-bold ${row.netBalance >= 0 ? 'text-primary' : 'text-red-600'}`}>
                          {row.netBalance > 0 ? '+' : ''}{formatCurrency(row.netBalance, language)}
                      </TableCell>
                  </TableRow>
                  ))}
                  {reportData.length === 0 && (
                      <TableRow><TableCell colSpan={4} className="h-32 text-center text-muted-foreground">{language === 'ar' ? 'لا توجد تسويات مالية لهذه الفترة.' : 'No adjustments for this period.'}</TableCell></TableRow>
                  )}
              </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
          <CardHeader>
              <CardTitle>{language === 'ar' ? 'سجل التسويات التفصيلي' : 'Detailed Adjustments Log'}</CardTitle>
          </CardHeader>
          <CardContent>
              <Table>
                  <TableHeader>
                      <TableRow>
                          <TableHead>{language === 'ar' ? 'الموظف' : 'Staff'}</TableHead>
                          <TableHead>{language === 'ar' ? 'التاريخ' : 'Date'}</TableHead>
                          <TableHead>{language === 'ar' ? 'البند' : 'Category'}</TableHead>
                          <TableHead>{language === 'ar' ? 'النوع' : 'Type'}</TableHead>
                          <TableHead className="text-end">{language === 'ar' ? 'المبلغ' : 'Amount'}</TableHead>
                      </TableRow>
                  </TableHeader>
                  <TableBody>
                      {filteredAdjustments.map(adj => (
                          <TableRow key={adj.id}>
                              <TableCell>{adj.userName}</TableCell>
                              <TableCell>{adj.date}</TableCell>
                              <TableCell>{adj.category}</TableCell>
                              <TableCell>
                                  <Badge variant={adj.type === 'bonus' ? 'default' : 'destructive'} className={adj.type === 'bonus' ? 'bg-green-600' : ''}>
                                      {adj.type === 'bonus' ? (language === 'ar' ? 'مكافأة' : 'Bonus') : (language === 'ar' ? 'خصم' : 'Discount')}
                                  </Badge>
                              </TableCell>
                              <TableCell className={`text-end font-bold ${adj.type === 'bonus' ? 'text-green-600' : 'text-red-600'}`}>
                                  {adj.type === 'bonus' ? '+' : '-'}{formatCurrency(adj.amount, language)}
                              </TableCell>
                          </TableRow>
                      ))}
                      {filteredAdjustments.length === 0 && (
                          <TableRow><TableCell colSpan={5} className="h-32 text-center text-muted-foreground">{language === 'ar' ? 'لا توجد بيانات.' : 'No data.'}</TableCell></TableRow>
                      )}
                  </TableBody>
              </Table>
          </CardContent>
      </Card>
    </div>
  );
}
