
"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { useLanguage } from "@/components/language-provider";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, PackageSearch } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function OrderSearchPage() {
  const { language } = useLanguage();
  const router = useRouter();
  const [searchTerm, setSearchTerm] = React.useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
        router.push(`/orders?search=${encodeURIComponent(searchTerm.trim())}`);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-200px)]">
      <div className="w-full max-w-2xl space-y-8 text-center">
        <div className="space-y-2">
            <div className="flex justify-center mb-4">
                <div className="p-4 bg-primary/10 rounded-full text-primary">
                    <PackageSearch className="h-12 w-12" />
                </div>
            </div>
            <h1 className="text-3xl font-black tracking-tight">
                {language === 'ar' ? 'بحث عن تفاصيل طلب' : 'Search Order Details'}
            </h1>
            <p className="text-muted-foreground">
                {language === 'ar' 
                    ? 'أدخل رقم الطلب، رقم الهاتف، أو اسم العميل للوصول إلى البيانات فوراً.' 
                    : 'Enter order ID, phone, or customer name to access data immediately.'}
            </p>
        </div>

        <Card className="border-2 border-primary shadow-xl overflow-hidden">
          <CardContent className="p-6">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-6 w-6 text-primary z-10" />
                    <Input 
                        placeholder={language === 'ar' ? 'رقم الطلب، هاتف، أو اسم...' : 'ID, Phone, or Name...'}
                        className="h-14 pl-12 text-xl font-black border-primary focus-visible:ring-primary bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 placeholder:text-slate-500 placeholder:font-normal"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        autoFocus
                    />
                </div>
                <Button type="submit" className="h-14 px-8 text-lg font-bold gap-2">
                    <Search className="h-5 w-5" />
                    {language === 'ar' ? 'بحث الآن' : 'Search Now'}
                </Button>
            </form>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            <div className="p-3 bg-muted/50 rounded-lg border border-dashed">{language === 'ar' ? 'رقم الأوردر' : 'Order ID'}</div>
            <div className="p-3 bg-muted/50 rounded-lg border border-dashed">{language === 'ar' ? 'رقم الموبايل' : 'Phone Number'}</div>
            <div className="p-3 bg-muted/50 rounded-lg border border-dashed">{language === 'ar' ? 'اسم العميل' : 'Customer Name'}</div>
        </div>
      </div>
    </div>
  );
}
