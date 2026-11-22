
"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { PlusCircle, MoreHorizontal, Trash2, Edit, Megaphone, Package } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/hooks/use-toast";
import { useDatabase, useUser } from "@/firebase";
import { ref, set, push, update, remove } from "firebase/database";
import type { AdType, Order } from "@/lib/types";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import { Badge } from "@/components/ui/badge";

const adTypeFormSchema = z.object({
  name: z.string().min(1, "اسم نوع الإعلان مطلوب"),
});
type AdTypeFormValues = z.infer<typeof adTypeFormSchema>;

export default function AdTypesPage() {
  const { language } = useLanguage();
  const { toast } = useToast();
  const database = useDatabase();
  const { user } = useUser();
  
  // Restricted access check
  const isSuperAdmin = user?.email === 'emergency.admin@elezz.com';

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [deleteAlertOpen, setDeleteAlertOpen] = React.useState(false);
  const [selectedAdType, setSelectedAdType] = React.useState<AdType | null>(null);

  const { data: adTypes, isLoading: isLoadingTypes } = useRealtimeCachedCollection<AdType>('ad-types');
  const { data: allOrders, isLoading: isLoadingOrders } = useRealtimeCachedCollection<Order>('orders');

  const adTypeCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    if (allOrders) {
      allOrders.forEach(order => {
        if (order.status !== 'ملغي' && order.adTypeName) {
          counts[order.adTypeName] = (counts[order.adTypeName] || 0) + 1;
        }
      });
    }
    return counts;
  }, [allOrders]);

  const form = useForm<AdTypeFormValues>({
    resolver: zodResolver(adTypeFormSchema),
    defaultValues: { name: "" },
  });

  // Default values if empty - only Super Admin can trigger initialization
  React.useEffect(() => {
    if (!isLoadingTypes && (!adTypes || adTypes.length === 0) && database && isSuperAdmin) {
        const defaults = [
            { name: language === 'ar' ? 'فيس بوك' : 'Facebook' },
            { name: language === 'ar' ? 'واتساب' : 'WhatsApp' },
            { name: language === 'ar' ? 'سؤال صديق' : 'Friend Recommendation' },
            { name: language === 'ar' ? 'يافطة في الطريق' : 'Billboard' },
        ];
        
        const updates: { [key: string]: any } = {};
        defaults.forEach(d => {
            const newRef = push(ref(database, 'ad-types'));
            updates[`ad-types/${newRef.key}`] = {
                id: newRef.key,
                name: d.name,
                createdAt: new Date().toISOString()
            };
        });
        update(ref(database), updates);
    }
  }, [isLoadingTypes, adTypes, database, language, isSuperAdmin]);

  React.useEffect(() => {
    if (selectedAdType) {
      form.reset({ name: selectedAdType.name });
    } else {
      form.reset({ name: "" });
    }
  }, [selectedAdType, form]);

  const handleDialogOpen = (type: AdType | null) => {
    setSelectedAdType(type);
    setDialogOpen(true);
  };
  
  const handleDeleteAlertOpen = (type: AdType) => {
    setSelectedAdType(type);
    setDeleteAlertOpen(true);
  };

  const onSubmit = async (data: AdTypeFormValues) => {
    if (!database || !isSuperAdmin) return;
    try {
      if (selectedAdType) {
        await update(ref(database, `ad-types/${selectedAdType.id}`), { name: data.name });
        toast({ title: language === 'ar' ? 'تم التحديث' : 'Updated Successfully' });
      } else {
        const newRef = push(ref(database, 'ad-types'));
        await set(newRef, {
            id: newRef.key,
            name: data.name,
            createdAt: new Date().toISOString()
        });
        toast({ title: language === 'ar' ? 'تمت الإضافة' : 'Added Successfully' });
      }
      setDialogOpen(false);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };

  const onDelete = async () => {
    if (!database || !selectedAdType || !isSuperAdmin) return;
    try {
      await remove(ref(database, `ad-types/${selectedAdType.id}`));
      toast({ title: language === 'ar' ? 'تم الحذف' : 'Deleted Successfully' });
      setDeleteAlertOpen(false);
    } catch (error: any) {
       toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };

  const isLoading = isLoadingTypes || isLoadingOrders;

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'أنواع الإعلانات' : 'Advertisement Types'}>
        {isSuperAdmin && (
            <Button onClick={() => handleDialogOpen(null)}>
                <PlusCircle className="me-2 h-4 w-4" />
                {language === 'ar' ? 'إضافة نوع جديد' : 'Add Type'}
            </Button>
        )}
      </PageHeader>
      
      <Card>
        <CardHeader>
            <div className="flex items-center gap-2">
                <Megaphone className="h-5 w-5 text-primary" />
                <CardTitle>{language === 'ar' ? 'قائمة مصادر الإعلانات' : 'Ad Sources List'}</CardTitle>
            </div>
        </CardHeader>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-start">{language === 'ar' ? 'الاسم' : 'Name'}</TableHead>
                  <TableHead className="text-center">{language === 'ar' ? 'عدد الطلبات' : 'Order Count'}</TableHead>
                  <TableHead className="text-start">{language === 'ar' ? 'تاريخ الإضافة' : 'Created At'}</TableHead>
                  {isSuperAdmin && <TableHead className="text-center w-24">{language === 'ar' ? 'إجراءات' : 'Actions'}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {adTypes.map(type => (
                  <TableRow key={type.id}>
                    <TableCell className="font-medium text-start">{type.name}</TableCell>
                    <TableCell className="text-center">
                        <Badge variant="secondary" className="gap-1 font-mono">
                            <Package className="h-3 w-3" />
                            {adTypeCounts[type.name] || 0}
                        </Badge>
                    </TableCell>
                    <TableCell className="text-start">{new Date(type.createdAt).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US')}</TableCell>
                    {isSuperAdmin && (
                        <TableCell className="text-center">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" className="h-8 w-8 p-0">
                                    <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => handleDialogOpen(type)}>
                                    <Edit className="me-2 h-4 w-4" />
                                    <span>{language === 'ar' ? 'تعديل' : 'Edit'}</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteAlertOpen(type)}>
                                    <Trash2 className="me-2 h-4 w-4" />
                                    <span>{language === 'ar' ? 'حذف' : 'Delete'}</span>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </TableCell>
                    )}
                  </TableRow>
                ))}
                {adTypes.length === 0 && (
                    <TableRow>
                        <TableCell colSpan={isSuperAdmin ? 4 : 3} className="h-24 text-center text-muted-foreground">
                            {language === 'ar' ? 'لا توجد أنواع مسجلة.' : 'No ad types registered.'}
                        </TableCell>
                    </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      {isSuperAdmin && (
        <>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                    <DialogTitle>{selectedAdType ? (language === 'ar' ? 'تعديل' : 'Edit') : (language === 'ar' ? 'إضافة جديد' : 'Add New')}</DialogTitle>
                    </DialogHeader>
                    <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                        <FormField control={form.control} name="name" render={({ field }) => (
                        <FormItem>
                            <FormLabel>{language === 'ar' ? 'اسم نوع الإعلان' : 'Ad Type Name'}</FormLabel>
                            <FormControl><Input placeholder={language === 'ar' ? 'مثلاً: إعلان فيس بوك' : 'e.g. Facebook Ad'} {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                        )} />
                        <DialogFooter>
                        <DialogClose asChild><Button variant="outline">{language === 'ar' ? 'إلغاء' : 'Cancel'}</Button></DialogClose>
                        <Button type="submit">{language === 'ar' ? 'حفظ' : 'Save'}</Button>
                        </DialogFooter>
                    </form>
                    </Form>
                </DialogContent>
            </Dialog>
            
            <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
                <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{language === 'ar' ? 'هل أنت متأكد؟' : 'Are you sure?'}</AlertDialogTitle>
                    <AlertDialogDescription>
                        {language === 'ar' ? 'سيتم حذف هذا النوع من القائمة. لن تتأثر الطلبات القديمة المسجلة بهذا النوع.' : 'This will remove the type from the list. Existing orders will not be affected.'}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{language === 'ar' ? 'إلغاء' : 'Cancel'}</AlertDialogCancel>
                    <AlertDialogAction onClick={onDelete} className="bg-destructive hover:bg-destructive/90">{language === 'ar' ? 'حذف' : 'Delete'}</AlertDialogAction>
                </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
      )}
    </div>
  );
}
