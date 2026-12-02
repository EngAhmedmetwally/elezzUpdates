"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/status-badge";
import { Printer, Search, Edit, History, Share2, Loader2, MessageSquare, Phone, Facebook, MapPin, Truck, Megaphone, ShieldAlert } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import type { Order, OrderStatus, StatusHistoryItem, User, ReceiptSettings, OrderStatusConfig, OrderItem, Governorate } from "@/lib/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatCurrency } from "@/lib/utils";
import { useDatabase, useUser as useAuthUser } from "@/firebase";
import { ref, runTransaction, get, push, child } from "firebase/database";
import { Skeleton } from "@/components/ui/skeleton";
import { useCachedDoc } from "@/hooks/use-cached-doc";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import { OrderForm } from "../new/order-form";
import { OrderEditHistory } from "../components/order-edit-history";
import { PendingOrdersList } from "../components/pending-orders-list";
import { ReceiptView } from "../components/receipt-view";
import { Label } from "@/components/ui/label";

function StatusHistoryTimeline({ history }: { history?: Record<string, StatusHistoryItem> }) {
    const { language } = useLanguage();
    const sortedHistory = React.useMemo(() => {
        if (!history) return [];
        return Object.entries(history)
            .map(([id, item]) => ({ ...item, id }))
            .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }, [history]);
    
    return (
        <Card>
            <CardHeader>
                <CardTitle>{language === 'ar' ? 'سجل حالات الطلب' : 'Order Status History'}</CardTitle>
            </CardHeader>
            <CardContent>
                 {sortedHistory.length > 0 ? (
                    <div className="relative space-y-4 before:absolute before:inset-y-0 before:left-2 before:w-0.5 before:bg-border rtl:before:left-auto rtl:before:right-2">
                        {sortedHistory.map((item, index) => (
                            <div key={item.id} className="relative ps-8 rtl:ps-0 rtl:pe-8">
                                <div className="absolute left-0 top-1.5 w-4 h-4 rounded-full border-2 border-background bg-primary z-10 rtl:left-auto rtl:right-0"></div>
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <StatusBadge status={item.status} />
                                        <span className="font-medium">{item.userName}</span>
                                        <span className="text-xs text-muted-foreground">
                                            {item.createdAt ? format(new Date(item.createdAt), "PPP p") : ''}
                                        </span>
                                    </div>
                                    {item.notes && <p className="text-sm text-muted-foreground mt-1 bg-muted/30 p-2 rounded border border-dashed text-start">{item.notes}</p>}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-muted-foreground">{language === 'ar' ? 'لا يوجد سجل لعرضه.' : 'No history to display.'}</p>
                )}
            </CardContent>
        </Card>
    )
}

export default function OrderDetailsPage() {
  const params = useParams();
  const id = typeof params.id === 'string' ? params.id : '';
  const { language } = useLanguage();
  const { toast } = useToast();
  const router = useRouter();
  const database = useDatabase();
  const { user: authUser } = useAuthUser();
  
  const { data: order, isLoading: isLoadingOrder, refetch } = useCachedDoc<Order>('orders', id);
  const { data: users } = useRealtimeCachedCollection<User>('users');
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');
  const { data: receiptSettingsCollection } = useRealtimeCachedCollection<ReceiptSettings>('receipt-settings');
  const { data: orderStatuses } = useRealtimeCachedCollection<OrderStatusConfig>('order-statuses');

  const [isNoteModalOpen, setIsNoteModalOpen] = React.useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = React.useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = React.useState(false);
  const [isSharePreviewOpen, setIsSharePreviewOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState<OrderStatus | null>(null);
  const [selectedCourierId, setSelectedCourierId] = React.useState<string>("");
  const [isSharing, setIsSharing] = React.useState(false);
  const [quickSearchTerm, setQuickSearchTerm] = React.useState("");
  const receiptRef = React.useRef<HTMLDivElement>(null);

  const receiptSettings = React.useMemo(() => receiptSettingsCollection?.[0] || null, [receiptSettingsCollection]);
  const couriers = React.useMemo(() => users?.filter(u => u.role === 'Courier' && u.status === 'نشط') || [], [users]);
  const canEditStatus = React.useMemo(() => (authUser?.permissions?.orders?.editStatus) || authUser?.role === 'Admin', [authUser]);

  // Authorization Check
  const isAuthorized = React.useMemo(() => {
      if (!order || !authUser) return true;
      const isSuperAdmin = authUser.email === 'emergency.admin@elezz.com';
      if (isSuperAdmin || authUser.role === 'Admin' || authUser.governorateId === 'all') return true;
      
      const orderGovId = order.governorateId || "alex";
      return orderGovId === authUser.governorateId;
  }, [order, authUser]);

  const currentBranchName = React.useMemo(() => {
    if (!order) return "";
    const govId = order.governorateId || "alex";
    const gov = governorates?.find(g => g.id === govId);
    return gov?.name || govId || "";
  }, [order, governorates]);
  
  const availableStatuses = React.useMemo(() => {
    if (!order || !canEditStatus || !orderStatuses?.length) return [];
    const currentStatusConfig = orderStatuses.find(s => s.name === order.status);
    if (!currentStatusConfig) return [];
    
    const available: Set<OrderStatus> = new Set();
    const currentLevel = currentStatusConfig.level;
    
    orderStatuses.forEach(s => {
      if (s.level > currentLevel) {
          available.add(s.name as OrderStatus);
      }
      if (s.isGeneral && s.name !== order.status) {
         if (s.name === 'ملغي') {
             const canCancelCompleted = authUser?.permissions?.orders?.cancelCompleted || authUser?.role === 'Admin';
             if (order.status !== 'مكتمل' || canCancelCompleted) {
                 available.add(s.name as OrderStatus);
             }
         } else {
             available.add(s.name as OrderStatus);
         }
      }
    });
    
    return Array.from(available).sort((a,b) => (orderStatuses.find(s=>s.name===a)?.level||0) - (orderStatuses.find(s=>s.name===b)?.level||0));
  }, [order, canEditStatus, orderStatuses, authUser]);
  
  const orderItems = React.useMemo(() => {
      if (!order) return [];
      return Array.isArray(order.items) ? order.items : Object.values(order.items || {});
  }, [order]);

  const itemsSubtotal = React.useMemo(() => orderItems.reduce((acc, item) => acc + (item.price * item.quantity), 0), [orderItems]);
  const canEditOrder = React.useMemo(() => (order && order.status !== 'مكتمل' && order.status !== 'ملغي') && (authUser?.role === 'Admin' || authUser?.permissions?.orders?.edit), [order, authUser]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickSearchTerm.trim()) {
        router.push(`/orders?search=${encodeURIComponent(quickSearchTerm.trim())}`);
        setQuickSearchTerm("");
    }
  };

  if (isLoadingOrder && !order) return <div className="p-8 space-y-8"><Skeleton className="h-20 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (!order) return (
    <div className="p-8 text-center space-y-4">
        <h2 className="text-xl font-bold">{language === 'ar' ? 'الطلب غير موجود' : 'Order Not Found'}</h2>
        <Button onClick={() => router.push('/orders')}>{language === 'ar' ? 'العودة لقائمة الطلبات' : 'Back to Orders'}</Button>
    </div>
  );

  if (!isAuthorized) {
    return (
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
            <ShieldAlert className="h-16 w-16 text-destructive" />
            <h2 className="text-2xl font-bold">{language === 'ar' ? 'غير مصرح لك' : 'Unauthorized'}</h2>
            <p className="text-muted-foreground text-center">
                {language === 'ar' 
                    ? 'هذا الطلب يتبع فرعاً آخر ولا تملك صلاحية الوصول إليه.' 
                    : 'This order belongs to another branch and you do not have permission to view it.'}
            </p>
            <Button onClick={() => router.push('/orders')}>{language === 'ar' ? 'العودة لقائمة طلباتك' : 'Back to your orders'}</Button>
        </div>
    );
  }

  const handleStatusUpdate = async (newStatus: OrderStatus, noteText: string, courierId?: string) => {
    if (!order || !database || !authUser) return;
    
    if (newStatus === 'تم الشحن' && !courierId) {
        toast({ variant: 'destructive', title: language === 'ar' ? 'خطأ' : 'Error', description: language === 'ar' ? 'يجب اختيار المندوب أولاً' : 'Courier must be selected' });
        return;
    }

    const orderRef = ref(database, order.path || `orders/${order.id}`);
    const selectedCourier = courierId ? couriers.find(c => c.id === courierId) : null;

    try {
        const now = new Date().toISOString();
        const commissionRulesSnap = await get(ref(database, 'commission-rules'));
        const commissionAmount = commissionRulesSnap.val()?.[newStatus]?.amount || 0;
        
        await runTransaction(orderRef, (current) => {
            if (current) {
                if (!current.statusHistory) current.statusHistory = {};
                const key = push(child(orderRef, 'statusHistory')).key;
                if (key) current.statusHistory[key] = { 
                    status: newStatus, 
                    notes: noteText, 
                    createdAt: now, 
                    userName: authUser.name || authUser.email || "System", 
                    userId: authUser.id 
                };
                current.status = newStatus;
                current.updatedAt = now;
                if (commissionAmount !== 0) current.totalCommission = (current.totalCommission || 0) + commissionAmount;
                
                if (newStatus === 'تم الشحن' && selectedCourier) {
                    current.courierId = selectedCourier.id;
                    current.courierName = selectedCourier.name;
                }
            }
            return current;
        });
        
        toast({ title: language === 'ar' ? 'تم التحديث' : 'Status Updated' });
        refetch();
        setIsNoteModalOpen(false);
        setNote("");
        setSelectedCourierId("");
    } catch (e: any) { 
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  }

  const executeSharing = async () => {
    if (!receiptRef.current || !order) return;
    setIsSharing(true);
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(receiptRef.current, { backgroundColor: '#ffffff', scale: 2 });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        const file = new File([blob], `receipt-${order.id}.png`, { type: 'image/png' });
        if (navigator.share) {
          await navigator.share({
            title: `Order #${order.id} Receipt`,
            text: `Receipt for order #${order.id} from ElEzz Market`,
            files: [file]
          });
        }
        else { const { saveAs } = await import('file-saver'); saveAs(blob, `receipt-${order.id}.png`); }
      }
      setIsSharePreviewOpen(false);
    } catch (error) { console.error(error); } finally { setIsSharing(false); }
  }

  return (
    <>
      <div className="print-hidden space-y-8">
        <PageHeader 
          title={
            <div className="flex flex-col">
              <span className="font-black">{`${language === 'ar' ? 'طلب رقم' : 'Order #'} ${order.id}`}</span>
              <span className="text-xs font-normal text-muted-foreground mt-1">
                {language === 'ar' ? 'الفرع:' : 'Branch:'} {currentBranchName}
              </span>
            </div>
          } 
        >
            <form onSubmit={handleQuickSearch} className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-6 w-6 text-primary z-10" />
                <Input 
                    placeholder={language === 'ar' ? 'بحث عن طلب آخر...' : 'Search another order...'} 
                    className="pl-10 h-14 border-primary border-2 focus-visible:ring-primary bg-white dark:bg-black text-slate-950 dark:text-white text-xl font-black placeholder:text-slate-400 placeholder:font-normal"
                    value={quickSearchTerm}
                    onChange={(e) => setQuickSearchTerm(e.target.value)}
                />
            </form>
        </PageHeader>

        <PendingOrdersList />

        {order.notes && (
            <Card className="border-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 shadow-md border-2">
                <CardContent className="p-6">
                    <div className="flex items-center gap-3 mb-3 text-yellow-800 dark:text-yellow-400">
                        <MessageSquare className="h-6 w-6" />
                        <h3 className="text-lg font-black text-start">{language === 'ar' ? 'ملاحظات الطلب الهامة' : 'Important Order Notes'}</h3>
                    </div>
                    <p className="text-base font-bold leading-relaxed text-start">{order.notes}</p>
                </CardContent>
            </Card>
        )}

        <div className="grid md:grid-cols-3 gap-8">
          <div className="md:col-span-2 space-y-8">
             <Card>
                <CardHeader><CardTitle>{language === 'ar' ? 'بيانات العميل بالكامل' : 'Full Customer Details'}</CardTitle></CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div className="space-y-1 text-start">
                            <label className="text-xs text-muted-foreground uppercase font-black">{language === 'ar' ? 'الاسم الكامل' : 'Full Name'}</label>
                            <p className="text-2xl font-black text-slate-900 dark:text-slate-50">{order.customerName}</p>
                        </div>
                        {order.facebookName && (
                            <div className="space-y-1 text-start">
                                <label className="text-xs text-muted-foreground uppercase font-black">{language === 'ar' ? 'رابط/اسم فيسبوك' : 'Facebook'}</label>
                                <p className="flex items-center gap-2 font-black text-blue-600">
                                    <Facebook className="h-4 w-4" /> {order.facebookName}
                                </p>
                            </div>
                        )}
                        <div className="space-y-1 text-start">
                            <label className="text-xs text-muted-foreground uppercase font-black">{language === 'ar' ? 'رقم الهاتف 1' : 'Phone 1'}</label>
                            <p className="flex items-center gap-2 text-xl font-black text-green-700 dark:text-green-400">
                                <Phone className="h-4 w-4" /> {order.customerPhone1}
                            </p>
                        </div>
                        {order.customerPhone2 && (
                            <div className="space-y-1 text-start">
                                <label className="text-xs text-muted-foreground uppercase font-black">{language === 'ar' ? 'رقم الهاتف 2' : 'Phone 2'}</label>
                                <p className="flex items-center gap-2 text-xl font-black">
                                    <Phone className="h-4 w-4 text-green-600" /> {order.customerPhone2}
                                </p>
                            </div>
                        )}
                        <div className="sm:col-span-2 space-y-1 text-start">
                            <label className="text-xs text-muted-foreground uppercase font-black">{language === 'ar' ? 'العنوان بالتفصيل' : 'Address'}</label>
                            <p className="flex items-start gap-2 text-lg font-bold bg-muted/30 p-4 rounded-xl border-2">
                                <MapPin className="h-6 w-6 mt-0.5 text-primary shrink-0" />
                                {order.customerAddress}
                            </p>
                        </div>
                        <div className="space-y-1 text-start">
                            <label className="text-xs text-muted-foreground uppercase font-black">{language === 'ar' ? 'المنطقة (Zoning)' : 'Zone'}</label>
                            <p className="inline-block px-5 py-2 bg-primary text-primary-foreground rounded-full text-sm font-black shadow-md">
                                {order.zoning}
                            </p>
                        </div>
                        <div className="space-y-1 text-start">
                            <label className="text-xs text-muted-foreground uppercase font-black">{language === 'ar' ? 'مصدر الطلب' : 'Ad Source'}</label>
                            <p className="flex items-center gap-2 text-lg font-black text-orange-600">
                                <Megaphone className="h-5 w-5" />
                                {order.adTypeName || '-'}
                            </p>
                        </div>
                        <div className="space-y-1 text-start">
                            <label className="text-xs text-muted-foreground uppercase font-black">{language === 'ar' ? 'طريقة الدفع' : 'Payment'}</label>
                            <p className="text-lg font-black">{order.paymentMethod}</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

             <Card>
                <CardHeader><CardTitle>{language === 'ar' ? 'منتجات الطلب' : 'Order Items'}</CardTitle></CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="font-black">{language === 'ar' ? 'المنتج' : 'Product'}</TableHead>
                                <TableHead className="text-center font-black">{language === 'ar' ? 'الكمية' : 'Qty'}</TableHead>
                                <TableHead className="text-end font-black">{language === 'ar' ? 'السعر' : 'Price'}</TableHead>
                                <TableHead className="text-end font-black">{language === 'ar' ? 'المجموع' : 'Total'}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {orderItems.map((item, index) => (
                                <TableRow key={index}>
                                    <TableCell className="text-start font-bold">{item.productName}</TableCell>
                                    <TableCell className="text-center font-black">{item.quantity}</TableCell>
                                    <TableCell className="text-end font-medium">{formatCurrency(item.price, language)}</TableCell>
                                    <TableCell className="text-end font-black text-slate-900 dark:text-slate-50">{formatCurrency(item.price * item.quantity, language)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <div className="mt-6 space-y-3 border-t-2 pt-4">
                        <div className="flex justify-between text-sm font-medium"><span>{language === 'ar' ? 'مجموع المنتجات' : 'Subtotal'}</span><span>{formatCurrency(itemsSubtotal, language)}</span></div>
                        <div className="flex justify-between text-sm font-medium"><span>{language === 'ar' ? 'تكلفة الشحن' : 'Shipping'}</span><span>{formatCurrency(order.shippingCost || 0, language)}</span></div>
                        <div className="flex justify-between font-black text-2xl text-primary border-t-4 border-double pt-4"><span>{language === 'ar' ? 'الإجمالي الكلي' : 'Total'}</span><span>{formatCurrency(order.total, language)}</span></div>
                    </div>
                </CardContent>
            </Card>
             <StatusHistoryTimeline history={order.statusHistory} />
          </div>
          <div className="space-y-8">
              <Card className="border-primary/40 bg-primary/5 border-2 shadow-sm">
                  <CardHeader><CardTitle>{language === 'ar' ? 'الإجراءات' : 'Actions'}</CardTitle></CardHeader>
                  <CardContent className="flex flex-col gap-3">
                      <Button variant="outline" className="w-full justify-start h-12 font-bold border-2" onClick={() => setIsHistoryModalOpen(true)}>
                          <History className="me-3 h-5 w-5" />
                          {language === 'ar' ? 'سجل التعديلات' : 'Edit History'}
                      </Button>
                      {canEditOrder && (
                          <Button variant="outline" className="w-full justify-start h-12 font-bold border-2" onClick={() => setIsEditModalOpen(true)}>
                              <Edit className="me-3 h-5 w-5" />
                              {language === 'ar' ? 'تعديل البيانات' : 'Edit Order'}
                          </Button>
                      )}
                      <Button variant="outline" className="w-full justify-start h-12 font-bold border-2" onClick={() => setIsSharePreviewOpen(true)}>
                          <Share2 className="me-3 h-5 w-5" />
                          {language === 'ar' ? 'مشاركة كصورة' : 'Share Image'}
                      </Button>
                      <Button variant="default" className="w-full justify-start h-12 font-black shadow-lg" onClick={() => window.print()}>
                          <Printer className="me-3 h-5 w-5" />
                          {language === 'ar' ? 'طباعة الفاتورة' : 'Print Receipt'}
                      </Button>
                  </CardContent>
              </Card>

              <Card className="border-orange-400 border-2">
                  <CardHeader><CardTitle>{language === 'ar' ? 'تغيير الحالة' : 'Change Status'}</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                      <StatusBadge status={order.status} className="w-full text-center py-3 text-lg font-black" />
                       <Select onValueChange={(val: OrderStatus) => { setSelectedStatus(val); setIsNoteModalOpen(true); }} disabled={availableStatuses.length === 0}>
                          <SelectTrigger className="h-12 font-bold border-2"><SelectValue placeholder={language === 'ar' ? "اختر حالة جديدة" : "Update status"} /></SelectTrigger>
                          <SelectContent>{availableStatuses.map(s => <SelectItem key={s} value={s} className="font-bold">{s}</SelectItem>)}</SelectContent>
                      </Select>
                  </CardContent>
              </Card>
              <Card>
                  <CardHeader><CardTitle>{language === 'ar' ? 'المسؤولين' : 'Personnel'}</CardTitle></CardHeader>
                  <CardContent className="space-y-4 text-sm text-start">
                      <div>
                          <p className="text-muted-foreground font-bold mb-1">{language === 'ar' ? 'الوسيط (Moderator)' : 'Moderator'}</p>
                          <p className="font-black text-base">{order.moderatorName}</p>
                      </div>
                      {order.courierName && (
                          <div>
                              <p className="text-muted-foreground font-bold mb-1">{language === 'ar' ? 'المندوب (Courier)' : 'Courier'}</p>
                              <p className="font-black text-base text-orange-600">{order.courierName}</p>
                          </div>
                      )}
                  </CardContent>
              </Card>
          </div>
        </div>
        
        <Dialog open={isSharePreviewOpen} onOpenChange={setIsSharePreviewOpen}>
            <DialogContent className="sm:max-w-md max-h-[90vh] flex flex-col p-0 overflow-hidden">
                <DialogHeader className="p-6 pb-2"><DialogTitle>{language === 'ar' ? 'معاينة الإيصال' : 'Receipt Preview'}</DialogTitle></DialogHeader>
                <ScrollArea className="flex-1 px-6 bg-muted/30">
                    <div className="py-6 flex justify-center"><div ref={receiptRef} className="inline-block shadow-lg border bg-white scale-95 origin-top"><ReceiptView order={order} language={language} settings={receiptSettings} /></div></div>
                </ScrollArea>
                <DialogFooter className="p-6 border-t bg-background">
                    <Button variant="outline" onClick={() => setIsSharePreviewOpen(false)}>{language === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
                    <Button onClick={executeSharing} disabled={isSharing}>{isSharing ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <Share2 className="h-4 w-4 mr-2" />}{language === 'ar' ? 'تأكيد وإرسال' : 'Confirm & Send'}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <Dialog open={isNoteModalOpen} onOpenChange={setIsNoteModalOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{language === 'ar' ? 'تحديث حالة الطلب' : 'Update Status'}</DialogTitle>
                    <DialogDescription>
                        {language === 'ar' ? `تغيير الحالة إلى: ${selectedStatus}` : `Changing status to: ${selectedStatus}`}
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    {selectedStatus === 'تم الشحن' && (
                        <div className="space-y-2 text-start">
                            <Label>{language === 'ar' ? 'اختر المندوب' : 'Select Courier'}</Label>
                            <Select onValueChange={setSelectedCourierId} value={selectedCourierId}>
                                <SelectTrigger className="h-11 border-2">
                                    <SelectValue placeholder={language === 'ar' ? 'اختر المندوب المسؤول' : 'Choose a courier'} />
                                </SelectTrigger>
                                <SelectContent>
                                    {couriers.map(c => <SelectItem key={c.id} value={c.id} className="font-bold">{c.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className="space-y-2 text-start">
                        <Label>{language === 'ar' ? 'ملاحظات التغيير' : 'Notes'}</Label>
                        <Textarea 
                            value={note} 
                            onChange={e => setNote(e.target.value)} 
                            placeholder={language === 'ar' ? 'اكتب ملاحظتك هنا (اختياري)...' : 'Write a note (optional)...'}
                            className="font-bold"
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => { setIsNoteModalOpen(false); setNote(""); setSelectedCourierId(""); }}>{language === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
                    <Button 
                        className="font-black"
                        disabled={selectedStatus === 'تم الشحن' && !selectedCourierId} 
                        onClick={() => handleStatusUpdate(selectedStatus!, note, selectedCourierId)}
                    >
                        {language === 'ar' ? 'تأكيد وحفظ' : 'Confirm & Save'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
          <DialogContent className="sm:max-w-3xl max-h-[95vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{language === 'ar' ? 'تعديل الطلب' : 'Edit Order'}</DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <OrderForm orderToEdit={order} onSuccess={() => {setIsEditModalOpen(false); refetch();}} />
            </div>
          </DialogContent>
        </Dialog>
        <Dialog open={isHistoryModalOpen} onOpenChange={setIsHistoryModalOpen}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>{language === 'ar' ? 'سجل التعديلات' : 'Edit History'}</DialogTitle></DialogHeader><OrderEditHistory history={order.editHistory} /></DialogContent></Dialog>
      </div>
      <div className="receipt-container" aria-hidden="true"><div className="inline-block bg-white"><ReceiptView order={order} language={language} settings={receiptSettings} /></div></div>
    </>
  );
}
