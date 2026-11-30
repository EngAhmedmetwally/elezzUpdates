
"use client";

import { PageHeader } from "@/components/page-header";
import { ReceiptSettingsForm } from "./components/receipt-settings-form";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { useLanguage } from "@/components/language-provider";
import { ReceiptPreview } from "./components/receipt-preview";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import { useDatabase, useUser } from "@/firebase";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import { ref, set, get, update, remove, runTransaction } from "firebase/database";
import type { ReceiptSettings, User, AppSettings, Order } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { OrderStatusSettings } from "./components/order-status-settings";
import { AlertCircle, CheckCircle2, ShieldCheck, Database, Search, RefreshCw, Loader2, Zap, ArrowRightLeft, ExternalLink } from "lucide-react";


const receiptSettingsSchema = z.object({
  showLogo: z.boolean().default(true),
  logoSize: z.coerce.number().min(20).max(300).default(100),
  headerText: z.string().optional(),
  showOrderId: z.boolean().default(true),
  showDate: z.boolean().default(true),
  showCustomerName: z.boolean().default(true),
  showFacebookName: z.boolean().default(true),
  showCustomerPhone: z.boolean().default(true),
  showCustomerPhone2: z.boolean().default(true),
  showCustomerAddress: z.boolean().default(true),
  showPaymentMethod: z.boolean().default(true),
  showOrderNotes: z.boolean().default(true),
  showItemsSubtotal: z.boolean().default(true),
  showShippingCost: z.boolean().default(true),
  showGrandTotal: z.boolean().default(true),
  footerText: z.string().optional(),
  mandatoryFooterText: z.string().optional(),
  showItemWeight: z.boolean().default(false),
  showItemPrice: z.boolean().default(true),
  showItemSubtotal: z.boolean().default(true),
  showCourierName: z.boolean().default(false),
  showModeratorName: z.boolean().default(false),
  showModeratorUsername: z.boolean().default(false),
  showTotalItems: z.boolean().default(true),
  showTotalWeight: z.boolean().default(true),
});

type ReceiptSettingsFormValues = z.infer<typeof receiptSettingsSchema>;

const appSettingsSchema = z.object({
  maxUsers: z.coerce.number().int().min(1, "العدد يجب أن يكون 1 على الأقل"),
  autoGenerateOrderId: z.boolean().default(false),
});

type AppSettingsFormValues = z.infer<typeof appSettingsSchema>;


export default function SettingsPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const { toast } = useToast();
  const database = useDatabase();
  const { user } = useUser();
  const isEmergencyAdmin = user?.email === 'emergency.admin@elezz.com';
  const canManageStatuses = user?.role === 'Admin' || isEmergencyAdmin;

  const { data: receiptSettingsCollection, isLoading: isLoadingReceiptSettings } = useRealtimeCachedCollection<ReceiptSettings>('receipt-settings');
  const { data: appSettingsCollection, isLoading: isLoadingAppSettings } = useRealtimeCachedCollection<AppSettings>('app-settings');
  const { data: usersData, isLoading: isLoadingUsers } = useRealtimeCachedCollection<User>('users');

  const [isProcessing, setIsProcessing] = React.useState(false);
  const [diagnosticsResult, setDiagnosticsResult] = React.useState<{duplicates: {id: string, paths: string[]}[], totalScanned: number} | null>(null);
  const [fixedRecords, setFixedRecords] = React.useState<{oldId: string, newId: string, time: string}[]>([]);
  
  const [deleteMonth, setDeleteMonth] = React.useState<number | undefined>();
  const [deleteYear, setDeleteYear] = React.useState<number | undefined>();
  const [deletePassword, setDeletePassword] = React.useState('');
  const [isAdvancedDeleteOpen, setIsAdvancedDeleteOpen] = React.useState(false);

  const currentReceiptSettings = React.useMemo(() => {
    if (!receiptSettingsCollection || receiptSettingsCollection.length === 0) return null;
    return receiptSettingsCollection[0];
  }, [receiptSettingsCollection]);
  
  const currentAppSettings = React.useMemo(() => {
    if (!appSettingsCollection || appSettingsCollection.length === 0) return null;
    return appSettingsCollection[0];
  }, [appSettingsCollection]);

  const receiptForm = useForm<ReceiptSettingsFormValues>({
    resolver: zodResolver(receiptSettingsSchema),
    defaultValues: {
        showLogo: true,
        logoSize: 100,
        showOrderId: true,
        showDate: true,
        showCustomerName: true,
        showFacebookName: true,
        showCustomerPhone: true,
        showCustomerPhone2: true,
        showCustomerAddress: true,
        showPaymentMethod: true,
        showOrderNotes: true,
        showItemsSubtotal: true,
        showShippingCost: true,
        showGrandTotal: true,
        showItemWeight: false,
        showItemPrice: true,
        showItemSubtotal: true,
        showCourierName: false,
        showModeratorName: false,
        showModeratorUsername: false,
        showTotalItems: true,
        showTotalWeight: true,
    }
  });

  const appSettingsForm = useForm<AppSettingsFormValues>({
    resolver: zodResolver(appSettingsSchema),
    defaultValues: {
        maxUsers: 10,
        autoGenerateOrderId: false,
    }
  });

  const watchedReceiptSettings = receiptForm.watch();
  
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);
  const months = Array.from({ length: 12 }, (_, i) => ({
      value: i + 1,
      label: new Date(0, i).toLocaleString(language === 'ar' ? 'ar-EG' : 'en-US', { month: 'long' }),
  }));

  React.useEffect(() => {
    if (currentReceiptSettings) {
        receiptForm.reset({ ...receiptForm.getValues(), ...currentReceiptSettings });
    }
  }, [currentReceiptSettings, receiptForm]);

  React.useEffect(() => {
    if (currentAppSettings) {
      appSettingsForm.reset({ 
          maxUsers: currentAppSettings.maxUsers || 10,
          autoGenerateOrderId: currentAppSettings.autoGenerateOrderId || false,
        });
    }
  }, [currentAppSettings, appSettingsForm]);

  async function onReceiptSubmit(data: ReceiptSettingsFormValues) {
    if (!database) return;
    try {
      await update(ref(database, 'receipt-settings/main'), data);
      toast({ title: language === 'ar' ? 'تم حفظ الإعدادات' : 'Settings Saved' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  }

  async function onAppSettingsSubmit(data: AppSettingsFormValues) {
    if (!database) return;
    try {
      await update(ref(database, 'app-settings/main'), data);
      toast({ title: language === 'ar' ? 'تم حفظ الإعدادات' : 'Settings Saved' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  }

  const handleRunDiagnostics = async () => {
      if (!database || !isEmergencyAdmin) return;
      setIsProcessing(true);
      try {
          const snapshot = await get(ref(database, 'orders'));
          if (!snapshot.exists()) {
              toast({ title: "No data found" });
              setIsProcessing(false);
              return;
          }
          
          const allOrders = snapshot.val();
          const idCounts = new Map<string, string[]>();
          let count = 0;

          const scanNode = (obj: any, currentPath: string) => {
              if (obj && typeof obj === 'object') {
                  if (obj.createdAt && (obj.id !== undefined)) {
                      const orderId = String(obj.id);
                      if (!idCounts.has(orderId)) idCounts.set(orderId, []);
                      idCounts.get(orderId)?.push(currentPath);
                      count++;
                  } else {
                      Object.keys(obj).forEach(k => scanNode(obj[k], `${currentPath}/${k}`));
                  }
              }
          };

          scanNode(allOrders, 'orders');

          const duplicates: {id: string, paths: string[]}[] = [];
          idCounts.forEach((paths, id) => {
              if (paths.length > 1) {
                  duplicates.push({ id, paths });
              }
          });

          setDiagnosticsResult({ duplicates, totalScanned: count });
          toast({ title: language === 'ar' ? 'تم الفحص' : 'Scan Done', description: `${count} orders checked.` });
      } catch (e: any) {
          toast({ variant: 'destructive', title: "Error", description: e.message });
      } finally {
          setIsProcessing(false);
      }
  };

  const handleAutoFix = async (oldId: string, recordPath: string) => {
      if (!database || !isEmergencyAdmin) return;
      setIsProcessing(true);
      try {
          const transactionResult = await runTransaction(ref(database, 'counters/orders'), (current) => {
              if (current === null) return 20001;
              return current + 1;
          });

          if (!transactionResult.committed) throw new Error('Counter failed');
          const generatedId = String(transactionResult.snapshot.val());

          const orderSnap = await get(ref(database, recordPath));
          const orderData = orderSnap.val();

          const updates: { [key: string]: any } = {};
          updates[`${recordPath}/id`] = generatedId;
          updates[`order-lookup/${generatedId}`] = recordPath;
          
          if (orderData?.customerPhone1) {
              updates[`customer-orders/${orderData.customerPhone1}/${generatedId}`] = true;
          }

          await update(ref(database), updates);
          
          setFixedRecords(prev => [{ oldId, newId: generatedId, time: new Date().toLocaleTimeString() }, ...prev]);
          
          toast({ 
              title: language === 'ar' ? 'تم الإصلاح' : 'Fixed', 
              description: language === 'ar' ? `الرقم الجديد هو: ${generatedId}` : `New ID assigned: ${generatedId}` 
          });
          
          handleRunDiagnostics();
      } catch (e: any) {
          toast({ variant: 'destructive', title: "Error", description: e.message });
          setIsProcessing(false);
      }
  };

  const handleFixIndexing = async () => {
    if (!database || !isEmergencyAdmin) return;
    setIsProcessing(true);
    try {
        const snapshot = await get(ref(database, 'orders'));
        if (!snapshot.exists()) return;
        const allOrders = snapshot.val();
        const updates: { [key: string]: string } = {};

        const scanAndIndex = (obj: any, path: string) => {
            if (obj && typeof obj === 'object') {
                if (obj.createdAt && obj.id) {
                    updates[`order-lookup/${obj.id}`] = path;
                } else {
                    Object.keys(obj).forEach(k => scanAndIndex(obj[k], `${path}/${k}`));
                }
            }
        };

        scanAndIndex(allOrders, 'orders');
        await update(ref(database), updates);
        toast({ title: language === 'ar' ? 'تمت المزامنة' : 'Synced' });
    } catch (e: any) {
        toast({ variant: 'destructive', title: "Error", description: e.message });
    } finally {
        setIsProcessing(false);
    }
  };

  const handleAdvancedDelete = async () => {
    if (!isEmergencyAdmin || deletePassword !== 'omarmeto' || !deleteYear || !deleteMonth || !database) {
      toast({ variant: "destructive", title: "Error" });
      return;
    }

    setIsProcessing(true);
    try {
      const deleteBeforeDate = new Date(deleteYear, deleteMonth - 1, 1);
      const snapshot = await get(ref(database, 'orders'));
      if (!snapshot.exists()) {
        toast({ title: "No Orders" });
        return;
      }

      const updates: { [key: string]: null } = {};
      let count = 0;
      const allOrdersData = snapshot.val();

      const scanAndDelete = (obj: any, path: string) => {
          if (obj && typeof obj === 'object') {
              if (obj.createdAt) {
                  if (new Date(obj.createdAt) < deleteBeforeDate) {
                      updates[path] = null;
                      if (obj.id) updates[`order-lookup/${obj.id}`] = null;
                      if (obj.customerPhone1) updates[`customer-orders/${obj.customerPhone1}/${obj.id}`] = null;
                      count++;
                  }
              } else {
                  Object.keys(obj).forEach(k => scanAndDelete(obj[k], `${path}/${k}`));
              }
          }
      };

      scanAndDelete(allOrdersData, 'orders');

      if (count > 0) {
        await update(ref(database), updates);
        toast({ title: "Done", description: `Deleted ${count} orders` });
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.message });
    } finally {
      setIsProcessing(false);
      setIsAdvancedDeleteOpen(false);
    }
  };

  const isLoading = isLoadingReceiptSettings || isLoadingAppSettings || isLoadingUsers;

  if (isLoading) return <div className="space-y-8"><PageHeader title="Settings" /><Skeleton className="h-96 w-full" /></div>;

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'الإعدادات' : 'Settings'} />
      <Tabs defaultValue="general" className="w-full">
        <TabsList className={cn("grid w-full", isEmergencyAdmin ? "grid-cols-3" : canManageStatuses ? "grid-cols-2" : "grid-cols-1")}>
          <TabsTrigger value="general">{language === 'ar' ? 'العامة' : 'General'}</TabsTrigger>
          {canManageStatuses && <TabsTrigger value="statuses">{language === 'ar' ? 'الحالات' : 'Statuses'}</TabsTrigger>}
          {isEmergencyAdmin && <TabsTrigger value="database">{language === 'ar' ? 'أدوات الإصلاح' : 'Repair Tools'}</TabsTrigger>}
        </TabsList>

        <TabsContent value="general" className="space-y-8 mt-6">
          {isEmergencyAdmin && (
            <Card>
                <Form {...appSettingsForm}>
                  <form onSubmit={appSettingsForm.handleSubmit(onAppSettingsSubmit)}>
                    <CardHeader>
                        <CardTitle>{language === 'ar' ? 'إدارة الخطة' : 'Plan Management'}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid md:grid-cols-2 gap-4">
                        <FormField control={appSettingsForm.control} name="maxUsers" render={({ field }) => (
                            <FormItem><FormLabel>Max Users</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl></FormItem>
                        )}/>
                         <FormField control={appSettingsForm.control} name="autoGenerateOrderId" render={({ field }) => (
                            <FormItem className="flex items-center justify-between rounded-lg border p-4">
                              <FormLabel>Auto-generate Order ID</FormLabel>
                              <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                            </FormItem>
                          )}/>
                      </div>
                    </CardContent>
                    <CardFooter className="border-t px-6 py-4"><Button type="submit">Save Plan</Button></CardFooter>
                  </form>
                </Form>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <Card className="lg:col-span-2">
                <CardHeader><CardTitle>Receipt Settings</CardTitle></CardHeader>
                <CardContent><ReceiptSettingsForm form={receiptForm} onSubmit={onReceiptSubmit} isAdmin={isEmergencyAdmin} /></CardContent>
            </Card>
            <div className="lg:sticky lg:top-20"><Card><CardHeader><CardTitle>Preview</CardTitle></CardHeader><CardContent><ReceiptPreview settings={watchedReceiptSettings} /></CardContent></Card></div>
          </div>
        </TabsContent>

        <TabsContent value="statuses" className="mt-6"><OrderStatusSettings /></TabsContent>

        <TabsContent value="database" className="mt-6 space-y-6">
            <Card className="border-blue-500 shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5 text-blue-600" />
                        {language === 'ar' ? 'أدوات حل مشاكل التكرار' : 'Duplicate Resolution Tools'}
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6 text-start">
                    <div className="flex flex-wrap gap-4">
                        <Button 
                            variant="default" 
                            className="gap-2 bg-blue-600 hover:bg-blue-700 h-12" 
                            onClick={handleRunDiagnostics} 
                            disabled={isProcessing}
                        >
                            {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
                            {language === 'ar' ? 'بدء فحص شامل للتكرارات' : 'Search All Duplicates'}
                        </Button>
                        <Button 
                            variant="outline" 
                            className="gap-2 h-12" 
                            onClick={handleFixIndexing} 
                            disabled={isProcessing}
                        >
                            <Database className="h-5 w-5" />
                            {language === 'ar' ? 'إعادة بناء الفهرس' : 'Rebuild Index'}
                        </Button>
                    </div>

                    {fixedRecords.length > 0 && (
                        <div className="p-4 bg-green-50 border border-green-200 rounded-xl space-y-2 animate-in slide-in-from-top duration-500">
                             <h4 className="font-bold text-green-800 flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4" />
                                {language === 'ar' ? 'طلبات تم إصلاحها مؤخراً:' : 'Recently Fixed Orders:'}
                             </h4>
                             <div className="grid gap-2">
                                {fixedRecords.map((rec, i) => (
                                    <div key={i} className="text-sm flex items-center justify-between bg-white p-3 rounded-lg border border-green-100 shadow-sm">
                                        <div className="flex items-center gap-4">
                                            <span className="text-[10px] text-muted-foreground font-mono">{rec.time}</span>
                                            <div className="flex items-center gap-2 font-mono">
                                                <span className="line-through opacity-40 text-xs">#{rec.oldId}</span>
                                                <ArrowRightLeft className="h-3 w-3 text-green-600" />
                                                <span className="font-bold text-lg text-green-700">#{rec.newId}</span>
                                            </div>
                                        </div>
                                        <Button variant="ghost" size="sm" className="h-8 gap-1 text-primary" onClick={() => router.push(`/orders/${rec.newId}`)}>
                                            <ExternalLink className="h-3 w-3" />
                                            {language === 'ar' ? 'عرض الطلب' : 'View Order'}
                                        </Button>
                                    </div>
                                ))}
                             </div>
                        </div>
                    )}

                    {diagnosticsResult && (
                        <div className="rounded-lg border p-6 bg-muted/20 space-y-6">
                            <div className="flex justify-between items-end border-b pb-4">
                                <div>
                                    <p className="text-xs text-muted-foreground uppercase font-bold">{language === 'ar' ? 'إجمالي الطلبات' : 'Total Orders'}</p>
                                    <p className="text-3xl font-black">{diagnosticsResult.totalScanned}</p>
                                </div>
                                <div className="text-end">
                                    <p className="text-xs text-muted-foreground uppercase font-bold">{language === 'ar' ? 'التكرارات' : 'Duplicates'}</p>
                                    <p className={cn("text-3xl font-black", diagnosticsResult.duplicates.length > 0 ? "text-red-600" : "text-green-600")}>
                                        {diagnosticsResult.duplicates.length}
                                    </p>
                                </div>
                            </div>
                            
                            {diagnosticsResult.duplicates.length > 0 && (
                                <div className="space-y-4">
                                    <h4 className="font-bold text-red-600 flex items-center gap-2">
                                        <AlertCircle className="h-4 w-4" />
                                        {language === 'ar' ? 'حل التكرارات المكتشفة:' : 'Solve Detected Duplicates:'}
                                    </h4>
                                    <div className="grid gap-3">
                                        {diagnosticsResult.duplicates.map(entry => (
                                            <div key={entry.id} className="p-4 bg-background border rounded-xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                                <div className="flex items-center gap-4">
                                                    <div className="bg-red-50 text-red-700 px-3 py-1 rounded-full font-mono font-bold border border-red-100">
                                                        #{entry.id}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {language === 'ar' ? 'موجود في' : 'Found in'} {entry.paths.length} {language === 'ar' ? 'سجلات' : 'records'}
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    {entry.paths.slice(1).map((path, idx) => (
                                                        <Button 
                                                            key={path} 
                                                            size="sm" 
                                                            className="h-8 gap-2 bg-orange-600 hover:bg-orange-700"
                                                            onClick={() => handleAutoFix(entry.id, path)}
                                                            disabled={isProcessing}
                                                        >
                                                            <Zap className="h-3 w-3" />
                                                            {language === 'ar' ? `إصلاح النسخة ${idx + 1}` : `Fix Record ${idx + 1}`}
                                                        </Button>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            
                            {diagnosticsResult.duplicates.length === 0 && (
                                <div className="flex items-center justify-center gap-2 text-green-600 bg-green-50 p-8 rounded-lg border border-green-100 font-bold">
                                    <CheckCircle2 className="h-6 w-6" />
                                    {language === 'ar' ? 'قاعدة البيانات نظيفة تماماً من التكرارات.' : 'Database is completely clean.'}
                                </div>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card className="border-orange-500/30">
                <CardHeader><CardTitle className="text-orange-600 text-sm">{language === 'ar' ? 'حذف البيانات القديمة' : 'Delete Old Data'}</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex gap-4">
                        <Select onValueChange={(val) => setDeleteMonth(Number(val))}><SelectTrigger><SelectValue placeholder="Month" /></SelectTrigger><SelectContent>{months.map(m => <SelectItem key={m.value} value={String(m.value)}>{m.label}</SelectItem>)}</SelectContent></Select>
                        <Select onValueChange={(val) => setDeleteYear(Number(val))}><SelectTrigger><SelectValue placeholder="Year" /></SelectTrigger><SelectContent>{years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent></Select>
                    </div>
                </CardContent>
                <CardFooter>
                    <AlertDialog open={isAdvancedDeleteOpen} onOpenChange={setIsAdvancedDeleteOpen}>
                        <AlertDialogTrigger asChild><Button variant="destructive" disabled={isProcessing || !deleteMonth || !deleteYear}>{language === 'ar' ? 'بدء التنظيف' : 'Start Cleanup'}</Button></AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader><AlertDialogTitle>Delete Permanently?</AlertDialogTitle></AlertDialogHeader>
                             <div className="space-y-2"><Label>Password</Label><Input type="password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} /></div>
                            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleAdvancedDelete}>Delete All</AlertDialogAction></AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </CardFooter>
            </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
