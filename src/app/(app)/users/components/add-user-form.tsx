
"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/components/language-provider";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { User, AppSettings, Permissions, Governorate } from "@/lib/types";
import { useDatabase, useDoc, useMemoFirebase } from "@/firebase";
import { ref, set, push, update } from "firebase/database";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import { AlertCircle, ShieldCheck, Truck } from "lucide-react";
import { cn } from "@/lib/utils";


const permissionsSchema = z.object({
  view: z.boolean().default(false),
  add: z.boolean().default(false),
  edit: z.boolean().default(false),
  delete: z.boolean().default(false),
});

const orderPermissionsSchema = permissionsSchema.extend({
    editStatus: z.boolean().default(false),
    cancel: z.boolean().default(false),
    cancelCompleted: z.boolean().default(false),
});

const reportPermissionsSchema = z.object({
  commissions: permissionsSchema.pick({ view: true }),
  products: permissionsSchema.pick({ view: true }),
  staff: permissionsSchema.pick({ view: true }),
  daily: permissionsSchema.pick({ view: true }),
  courierCollection: permissionsSchema.pick({ view: true }),
  shipping: permissionsSchema.pick({ view: true }),
  preparationTime: permissionsSchema.pick({ view: true }),
  cancelled: permissionsSchema.pick({ view: true }),
  adjustments: permissionsSchema.pick({ view: true }),
  adTypes: permissionsSchema.pick({ view: true }),
  productsComparison: permissionsSchema.pick({ view: true }),
  moderatorsComparison: permissionsSchema.pick({ view: true }),
});


const getUserFormSchema = (isEditMode: boolean) => z.object({
  fullName: z.string().min(1, "الاسم الكامل مطلوب"),
  username: z.string().optional(),
  password: z.string().optional(),
  role: z.enum(["Admin", "Moderator", "Courier"]),
  governorateId: z.string().min(1, "المحافظة مطلوبة"),
  phone1: z.string().optional(),
  phone2: z.string().optional(),
  orderVisibility: z.enum(["all", "own"]).default("own"),
  permissions: z.object({
    dashboard: permissionsSchema.pick({ view: true }),
    orders: orderPermissionsSchema,
    customers: permissionsSchema.pick({ view: true }),
    products: permissionsSchema,
    users: permissionsSchema,
    shipping: permissionsSchema,
    adTypes: permissionsSchema,
    onHoldOrders: permissionsSchema.pick({ view: true }),
    commissions: permissionsSchema.pick({ view: true, edit: true }),
    adjustments: permissionsSchema,
    whatsapp: permissionsSchema.pick({ view: true, edit: true }),
    settings: permissionsSchema.pick({ view: true, edit: true }),
    reports: reportPermissionsSchema,
  }).optional(),
}).superRefine((data, ctx) => {
    if (data.role !== 'Courier') {
        if (!data.username || data.username.length < 1) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "اسم المستخدم مطلوب",
                path: ['username'],
            });
        }
        if (!isEditMode && (!data.password || data.password.length < 6)) {
             ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "كلمة المرور يجب أن لا تقل عن 6 أحرف",
                path: ['password'],
            });
        }
    }
});


type UserFormValues = z.infer<ReturnType<typeof getUserFormSchema>>;

const screensConfig = [
  { id: 'dashboard', name: 'Dashboard', arName: 'لوحة التحكم', perms: ['view'] },
  { id: 'orders', name: 'Orders', arName: 'الطلبات', perms: ['view', 'add', 'edit', 'delete', 'editStatus', 'cancel', 'cancelCompleted'] },
  { id: 'customers', name: 'Customers', arName: 'العملاء', perms: ['view'] },
  { id: 'products', name: 'Products', arName: 'المنتجات', perms: ['view', 'add', 'edit', 'delete'] },
  { id: 'users', name: 'Users', arName: 'المستخدمون', perms: ['view', 'add', 'edit', 'delete'] },
  { id: 'adTypes', name: 'Ad Types', arName: 'أنواع الإعلانات', perms: ['view', 'add', 'edit', 'delete'] },
  { id: 'shipping', name: 'Shipping', arName: 'الشحن', perms: ['view', 'add', 'edit', 'delete'] },
  { id: 'onHoldOrders', name: 'On Hold Orders', arName: 'الطلبات المعلقة', perms: ['view'] },
  { id: 'commissions', name: 'Commissions', arName: 'العمولات', perms: ['view', 'edit'] },
  { id: 'adjustments', name: 'Adjustments', arName: 'الخصومات والمكافآت', perms: ['view', 'add', 'edit', 'delete'] },
  { id: 'whatsapp', name: 'WhatsApp', arName: 'واتساب', perms: ['view', 'edit'] },
  { id: 'settings', name: 'Settings', arName: 'الإعدادات', perms: ['view', 'edit'] },
] as const;

const reportScreensConfig = [
    { id: 'commissions', name: 'Commissions', arName: 'العمولات' },
    { id: 'adjustments', name: 'Bonuses & Discounts', arName: 'الخصومات والمكافآت' },
    { id: 'products', name: 'Products', arName: 'المنتجات' },
    { id: 'productsComparison', name: 'Products Comparison', arName: 'مقارنة المنتجات' },
    { id: 'staff', name: 'Staff', arName: 'الموظفون' },
    { id: 'moderatorsComparison', name: 'Moderators Comparison', arName: 'مقارنة الوسطاء' },
    { id: 'daily', name: 'Daily', arName: 'اليومي' },
    { id: 'adTypes', name: 'Ad Performance', arName: 'أداء الإعلانات' },
    { id: 'courierCollection', name: 'Courier Collection', arName: 'تحصيل المناديب' },
    { id: 'shipping', name: 'Shipping', arName: 'الشحن' },
    { id: 'preparationTime', name: 'Preparation Time', arName: 'وقت التجهيز' },
    { id: 'cancelled', name: 'Cancelled Orders', arName: 'الطلبات الملغاة' },
] as const;


const permLabels = {
    view: { en: 'View', ar: 'عرض' },
    add: { en: 'Add', ar: 'إضافة' },
    edit: { en: 'Edit', ar: 'تعديل' },
    delete: { en: 'Delete', ar: 'حذف' },
    editStatus: { en: 'Edit Status', ar: 'تعديل الحالة' },
    cancel: { en: 'Cancel', ar: 'إلغاء' },
    cancelCompleted: { en: 'Cancel Completed', ar: 'إلغاء المكتمل' },
};
type Perm = keyof typeof permLabels;

interface AddUserFormProps {
  onSuccess?: () => void;
  userToEdit?: User;
}

const defaultPermissions: Permissions = {
    dashboard: { view: true },
    orders: { view: true, add: true, edit: false, delete: false, editStatus: true, cancel: false, cancelCompleted: false },
    customers: { view: true },
    products: { view: true, add: true, edit: true, delete: false },
    users: { view: false, add: false, edit: false, delete: false },
    adTypes: { view: true, add: true, edit: true, delete: false },
    shipping: { view: true, add: true, edit: true, delete: false },
    onHoldOrders: { view: true },
    commissions: { view: true, edit: true },
    adjustments: { view: true, add: true, edit: true, delete: false },
    whatsapp: { view: false, edit: false },
    settings: { view: false, edit: false },
    governorates: { view: false, add: false, edit: false, delete: false },
    reports: {
        commissions: { view: true },
        adjustments: { view: true },
        products: { view: true },
        productsComparison: { view: false },
        staff: { view: true },
        moderatorsComparison: { view: false },
        daily: { view: true },
        courierCollection: { view: true },
        shipping: { view: true },
        preparationTime: { view: true },
        cancelled: { view: true },
        adTypes: { view: true },
    },
};

export function AddUserForm({ onSuccess, userToEdit }: AddUserFormProps) {
  const { toast } = useToast();
  const { language } = useLanguage();
  const database = useDatabase();
  const isEditMode = !!userToEdit;
  
  const formSchema = getUserFormSchema(isEditMode);
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');
  const { data: allUsers } = useRealtimeCachedCollection<User>('users');
  
  const appSettingsRef = useMemoFirebase(() => database ? ref(database, 'app-settings/main') : null, [database]);
  const { data: appSettings } = useDoc<AppSettings>(appSettingsRef);

  const billableUsers = allUsers?.filter(u => u.role !== 'Courier') || [];
  const maxUsers = appSettings?.maxUsers || 10;
  const currentBillableCount = billableUsers.length;
  const remaining = maxUsers - currentBillableCount;

  const form = useForm<UserFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: "",
      username: "",
      password: "",
      role: "Moderator",
      governorateId: "alex",
      phone1: "",
      phone2: "",
      orderVisibility: "own",
      permissions: defaultPermissions
    },
  });
  
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const role = form.watch("role");

  React.useEffect(() => {
    if (userToEdit) {
      const basePerms = userToEdit.permissions || defaultPermissions;
      const reportPerms = (userToEdit.permissions?.reports || defaultPermissions.reports) as any;

      const mergedPermissions = {
          ...defaultPermissions,
          ...basePerms,
          reports: {
              ...defaultPermissions.reports,
              ...reportPerms
          }
      };

      form.reset({
        fullName: userToEdit.name,
        username: userToEdit.username,
        password: '',
        role: userToEdit.role,
        governorateId: userToEdit.governorateId || "alex",
        phone1: userToEdit.phone1 || "",
        phone2: userToEdit.phone2 || "",
        orderVisibility: userToEdit.orderVisibility || 'own',
        permissions: mergedPermissions as any
      });
    }
  }, [userToEdit, form])


  async function onSubmit(data: UserFormValues) {
    setIsSubmitting(true);
    if (!database) {
        toast({ variant: "destructive", title: "Database error" });
        setIsSubmitting(false);
        return;
    }

    // Plan Limit Check - Exempt Couriers
    if (!isEditMode && data.role !== 'Courier') {
        if (currentBillableCount >= maxUsers) {
            toast({ 
                variant: "destructive", 
                title: language === 'ar' ? "وصلت للحد الأقصى" : "Limit Reached", 
                description: language === 'ar' 
                    ? `لا يمكن إضافة أكثر من ${maxUsers} مستخدم (وسطاء/مديرين) في خطتك الحالية.` 
                    : `You cannot add more than ${maxUsers} billable users in your current plan.` 
            });
            setIsSubmitting(false);
            return;
        }
    }
    
    let finalPermissions: any = data.permissions;
    if (data.role === 'Courier') finalPermissions = defaultPermissions;

    try {
        if (isEditMode && userToEdit) {
            const userRef = ref(database, `users/${userToEdit.id}`);
            const userDataToUpdate: any = {
              name: data.fullName,
              username: data.username || userToEdit.username,
              email: `${data.username || userToEdit.username}@elezz.com`,
              role: data.role,
              governorateId: data.governorateId,
              phone1: data.phone1 || "",
              phone2: data.phone2 || "",
              orderVisibility: data.orderVisibility,
              permissions: finalPermissions,
            };

            if(data.password) userDataToUpdate.password = data.password;

            await update(userRef, userDataToUpdate);
            toast({ title: language === 'ar' ? 'تم التحديث' : "Updated" });
            onSuccess?.();
        } else {
            const newUserRef = push(ref(database, 'users'));
            const newUserId = newUserRef.key!;
            
            // If it's a courier, username/password can be dummy or absent if system allows
            const username = data.role === 'Courier' ? `courier_${newUserId.substring(1, 6)}` : data.username!;
            const password = data.role === 'Courier' ? 'no_login' : data.password!;
            
            const newUser: User = {
                id: newUserId,
                name: data.fullName,
                username: username,
                email: `${username}@elezz.com`,
                password: password,
                role: data.role,
                governorateId: data.governorateId,
                phone1: data.phone1 || "",
                phone2: data.phone2 || "",
                orderVisibility: data.orderVisibility,
                permissions: finalPermissions as any,
                createdAt: new Date().toISOString(),
                status: "نشط",
                avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${username}`
            };

            await set(newUserRef, newUser);
            toast({ title: language === 'ar' ? 'تم الإنشاء' : "Created" });
            onSuccess?.();
        }
    } catch (error: any) {
        toast({ variant: "destructive", title: "Error", description: error.message });
    } finally {
        setIsSubmitting(false);
    }
  }

  const roles = {
    Admin: language === 'ar' ? 'مدير' : 'Admin',
    Moderator: language === 'ar' ? 'وسيط' : 'Moderator',
    Courier: language === 'ar' ? 'مندوب' : 'Courier',
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        
        {role === 'Courier' ? (
             <div className="p-3 rounded-lg border flex items-center gap-3 text-sm bg-orange-50 border-orange-100 text-orange-800">
                <Truck className="h-5 w-5" />
                <p>
                    {language === 'ar' 
                        ? `المناديب غير محتسبين في الخطة. يمكنك إضافة أي عدد منهم.` 
                        : `Couriers are not counted in the plan limit. You can add as many as you need.`}
                </p>
             </div>
        ) : !isEditMode && (
             <div className={cn("p-3 rounded-lg border flex items-center gap-3 text-sm", remaining > 0 ? "bg-blue-50 border-blue-100 text-blue-800" : "bg-red-50 border-red-100 text-red-800")}>
                {remaining > 0 ? <ShieldCheck className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
                <p>
                    {language === 'ar' 
                        ? `حالة الخطة: متبقي لك ${remaining} أماكن للمستخدمين (وسطاء/مديرين).` 
                        : `Plan Status: You have ${remaining} slots left for billable users.`}
                </p>
             </div>
        )}

        <FormField
          control={form.control}
          name="fullName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{language === 'ar' ? 'الاسم الكامل للموظف/المندوب' : 'Full Name'}</FormLabel>
              <FormControl><Input {...field} value={field.value ?? ''} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        
        <FormField
          control={form.control}
          name="role"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{language === 'ar' ? 'نوع الحساب (الدور)' : 'Role'}</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="Admin">{roles.Admin}</SelectItem>
                  <SelectItem value="Moderator">{roles.Moderator}</SelectItem>
                  <SelectItem value="Courier">{roles.Courier}</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {role !== 'Courier' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in fade-in duration-300">
                <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>{language === 'ar' ? 'اسم دخول النظام' : 'Username'}</FormLabel>
                    <FormControl><Input {...field} value={field.value ?? ''} /></FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
                <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>{language === 'ar' ? 'كلمة المرور' : 'Password'}</FormLabel>
                    <FormControl><Input type="password" placeholder={isEditMode ? "اتركه فارغاً للإبقاء على الحالية" : ""} {...field} value={field.value ?? ''} /></FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
            </div>
        )}

        <FormField
          control={form.control}
          name="governorateId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{language === 'ar' ? 'المحافظة / الفرع' : 'Assigned Governorate'}</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="all">{language === 'ar' ? 'جميع المحافظات' : 'All Governorates'}</SelectItem>
                  {governorates.map(gov => <SelectItem key={gov.id} value={gov.id}>{gov.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="phone1"
                render={({ field }) => (
                <FormItem>
                    <FormLabel>{language === 'ar' ? 'رقم الهاتف 1' : 'Phone 1'}</FormLabel>
                    <FormControl><Input {...field} value={field.value ?? ''}/></FormControl>
                </FormItem>
                )}
            />
             <FormField
                control={form.control}
                name="phone2"
                render={({ field }) => (
                <FormItem>
                    <FormLabel>{language === 'ar' ? 'رقم الهاتف 2' : 'Phone 2'}</FormLabel>
                    <FormControl><Input {...field} value={field.value ?? ''}/></FormControl>
                </FormItem>
                )}
            />
        </div>
        
        {role !== 'Courier' && (
        <div className="space-y-6 animate-in fade-in duration-500">
            <FormField
            control={form.control}
            name="orderVisibility"
            render={({ field }) => (
                <FormItem className="space-y-3">
                <FormLabel>{language === 'ar' ? 'صلاحية رؤية الطلبات' : 'Visibility'}</FormLabel>
                <FormControl>
                    <RadioGroup onValueChange={field.onChange} value={field.value} className="flex gap-4">
                        <FormItem className="flex items-center space-x-2 space-y-0"><FormControl><RadioGroupItem value="own" /></FormControl><FormLabel>{language === 'ar' ? 'طلباته فقط' : 'Own Only'}</FormLabel></FormItem>
                        <FormItem className="flex items-center space-x-2 space-y-0"><FormControl><RadioGroupItem value="all" /></FormControl><FormLabel>{language === 'ar' ? 'رؤية الكل' : 'All Orders'}</FormLabel></FormItem>
                    </RadioGroup>
                </FormControl>
                </FormItem>
            )}
            />
            
            <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="permissions" className="border-none">
                <AccordionTrigger className="bg-muted px-4 rounded-lg hover:no-underline">{language === 'ar' ? 'تخصيص الصلاحيات المتقدمة' : 'Advanced Permissions'}</AccordionTrigger>
                <AccordionContent className="pt-4">
                    <div className="space-y-4">
                        {screensConfig.map((screen) => (
                            <div key={screen.id} className="rounded-md border p-4">
                                <h4 className="font-bold mb-4 border-b pb-2">{language === 'ar' ? screen.arName : screen.name}</h4>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4">
                                    {(screen.perms as readonly Perm[]).map(perm => (
                                            <FormField
                                                key={perm}
                                                control={form.control}
                                                name={('permissions.' + screen.id + '.' + perm) as any}
                                                render={({ field }) => (
                                                    <FormItem className="flex flex-row items-center space-x-2 space-y-0 rtl:space-x-reverse">
                                                        <FormControl><Checkbox checked={!!field.value} onCheckedChange={field.onChange}/></FormControl>
                                                        <FormLabel className="font-normal cursor-pointer">{language === 'ar' ? permLabels[perm].ar : permLabels[perm].en}</FormLabel>
                                                    </FormItem>
                                                )}
                                            />
                                        ))
                                    }
                                </div>
                            </div>
                        ))}
                        
                        <div className="rounded-md border p-4">
                            <h4 className="font-bold mb-4 border-b pb-2">{language === 'ar' ? 'تقارير' : 'Reports'}</h4>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4">
                                {reportScreensConfig.map(report => (
                                    <FormField
                                        key={report.id}
                                        control={form.control}
                                        name={`permissions.reports.${report.id}.view` as any}
                                        render={({ field }) => (
                                            <FormItem className="flex flex-row items-center space-x-2 space-y-0 rtl:space-x-reverse">
                                                <FormControl><Checkbox checked={!!field.value} onCheckedChange={field.onChange}/></FormControl>
                                                <FormLabel className="font-normal cursor-pointer">{language === 'ar' ? report.arName : report.name}</FormLabel>
                                            </FormItem>
                                        )}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                </AccordionContent>
            </AccordionItem>
            </Accordion>
        </div>
        )}

        <div className="flex justify-end gap-3 pt-4">
          <Button type="submit" disabled={isSubmitting} className="min-w-[120px]">
              {isSubmitting ? "..." : (isEditMode ? (language === 'ar' ? 'حفظ التعديلات' : "Save") : (language === 'ar' ? 'إضافة الحساب' : "Add User"))}
          </Button>
        </div>
      </form>
    </Form>
  );
}
