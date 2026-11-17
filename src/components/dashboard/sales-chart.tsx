
"use client";

import { Bar, BarChart, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { useLanguage } from "@/components/language-provider";
import { formatCurrency } from "@/lib/utils";

const chartConfig = {
  sales: {
    label: "Sales",
    color: "hsl(var(--primary))",
  },
};

interface SalesChartProps {
    data: { month: string; sales: number }[];
}

export function SalesChart({ data: chartData }: SalesChartProps) {
  const { language } = useLanguage();
  const chartTitle = language === 'ar' ? 'نظرة عامة على المبيعات' : 'Sales Overview';
  const chartDescription = language === 'ar' ? 'المبيعات مع مرور الوقت' : 'Sales over time';

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>{chartTitle}</CardTitle>
        <CardDescription>{chartDescription}</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="h-[300px] w-full">
          <BarChart accessibilityLayer data={chartData} margin={{ top: 20, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.2} />
            <XAxis
              dataKey="month"
              tickLine={false}
              tickMargin={10}
              axisLine={false}
              tick={{ fontSize: 10 }}
            />
            <YAxis 
                tick={{ fontSize: 10 }} 
                axisLine={false}
                tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--muted))', opacity: 0.2 }}
              content={<ChartTooltipContent 
                indicator="dot" 
                formatter={(value) => formatCurrency(Number(value), language)}
              />}
            />
            <Bar dataKey="sales" fill="var(--color-sales)" radius={[4, 4, 0, 0]} barSize={40} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
