
"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { PlusCircle, MoreHorizontal, Trash2, Edit, ShieldAlert } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/hooks/use-toast";
import { useDatabase, useUser } from "@/firebase";
import { ref, set, push, update, remove } from "firebase/database";
import type { Governorate } from "@/lib/types";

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

const govFormSchema = z.object({
  name: z.string().min(1, "اسم المحافظة مطلوب"),
});
type GovFormValues = z.infer<typeof govFormSchema>;

export default function GovernoratesPage() {
  const { language } = useLanguage();
  const { toast } = useToast();
  const database = useDatabase();
  const { user } = useUser();
  
  // Strictly restricted to the Singleton Admin Account
  const isSuperAdmin = user?.email === 'emergency.admin@elezz.com';

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [deleteAlertOpen, setDeleteAlertOpen] = React.useState(false);
  const [selectedGov, setSelectedGov] = React.useState<Governorate | null>(null);

  const { data: governorates, isLoading } = useRealtimeCachedCollection<Governorate>('governorates');

  const form = useForm<GovFormValues>({
    resolver: zodResolver(govFormSchema),
    defaultValues: { name: "" },
  });

  // Default "Alexandria" if empty
  React.useEffect(() => {
    if (!isLoading && governorates.length === 0 && database && isSuperAdmin) {
        const alexRef = ref(database, 'governorates/alex');
        set(alexRef, {
            id: 'alex',
            name: language === 'ar' ? 'الإسكندرية' : 'Alexandria',
            createdAt: new Date().toISOString()
        });
    }
  }, [isLoading, governorates, database, language, isSuperAdmin]);

  React.useEffect(() => {
    if (selectedGov) {
      form.reset({ name: selectedGov.name });
    } else {
      form.reset({ name: "" });
    }
  }, [selectedGov, form]);

  if (!isSuperAdmin) {
    return (
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
            <ShieldAlert className="h-16 w-16 text-destructive" />
            <h2 className="text-2xl font-bold">{language === 'ar' ? 'غير مصرح' : 'Unauthorized'}</h2>
            <p className="text-muted-foreground">{language === 'ar' ? 'هذه الشاشة مخصصة للمسؤول الرئيسي فقط.' : 'This screen is for the super admin only.'}</p>
        </div>
    );
  }

  const handleDialogOpen = (gov: Governorate | null) => {
    setSelectedGov(gov);
    setDialogOpen(true);
  };
  
  const handleDeleteAlertOpen = (gov: Governorate) => {
    setSelectedGov(gov);
    setDeleteAlertOpen(true);
  };

  const onSubmit = async (data: GovFormValues) => {
    if (!database) return;
    try {
      if (selectedGov) {
        await update(ref(database, `governorates/${selectedGov.id}`), { name: data.name });
        toast({ title: language === 'ar' ? 'تم تحديث المحافظة' : 'Governorate Updated' });
      } else {
        const newRef = push(ref(database, 'governorates'));
        await set(newRef, {
            id: newRef.key,
            name: data.name,
            createdAt: new Date().toISOString()
        });
        toast({ title: language === 'ar' ? 'تمت إضافة المحافظة' : 'Governorate Added' });
      }
      setDialogOpen(false);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };

  const onDelete = async () => {
    if (!database || !selectedGov) return;
    try {
      await remove(ref(database, `governorates/${selectedGov.id}`));
      toast({ title: language === 'ar' ? 'تم حذف المحافظة' : 'Governorate Deleted' });
      setDeleteAlertOpen(false);
    } catch (error: any) {
       toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader title={language === 'ar' ? 'إدارة المحافظات' : 'Manage Governorates'}>
        <Button onClick={() => handleDialogOpen(null)}>
          <PlusCircle className="me-2 h-4 w-4" />
          {language === 'ar' ? 'إضافة محافظة' : 'Add Governorate'}
        </Button>
      </PageHeader>
      
      <Card>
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
                  <TableHead>{language === 'ar' ? 'اسم المحافظة' : 'Governorate Name'}</TableHead>
                  <TableHead className="text-center w-24">{language === 'ar' ? 'إجراءات' : 'Actions'}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {governorates.map(gov => (
                  <TableRow key={gov.id}>
                    <TableCell className="font-medium">{gov.name}</TableCell>
                    <TableCell className="text-center">
                       <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleDialogOpen(gov)}>
                              <Edit className="me-2 h-4 w-4" />
                              <span>تعديل</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteAlertOpen(gov)}>
                              <Trash2 className="me-2 h-4 w-4" />
                              <span>حذف</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{selectedGov ? 'تعديل محافظة' : 'إضافة محافظة جديدة'}</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>اسم المحافظة</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter>
                  <DialogClose asChild><Button variant="outline">إلغاء</Button></DialogClose>
                  <Button type="submit">حفظ</Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
      </Dialog>
      
      <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>هل أنت متأكد؟</AlertDialogTitle>
            <AlertDialogDescription>سيتم حذف المحافظة نهائياً من النظام.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-destructive hover:bg-destructive/90">حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
