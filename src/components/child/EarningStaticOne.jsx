import React, { useEffect, useMemo, useState } from "react";
import ReactApexChart from "react-apexcharts";
import { Icon } from "@iconify/react/dist/iconify.js";
import { getMonthwiseRevenue } from "../../api/getMonthwiseRevenue";

const MONTH_ORDER = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const toAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
};

const EarningStaticOne = () => {
  const [loading, setLoading] = useState(true);
  const [showRevenueValues, setShowRevenueValues] = useState(false);

  const [financialTotals, setFinancialTotals] = useState({
    revenue: 0,
    teacherPayout: 0,
    grossProfit: 0,
  });

  const [chartData, setChartData] = useState({
    series: [
      { name: "Total Revenue", data: [] },
      { name: "Teacher Payout", data: [] },
      { name: "Gross Profit", data: [] },
    ],
    categories: [],
  });

  const formatAed = (value) =>
    toAmount(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const secureAed = (value) =>
    showRevenueValues ? `AED ${formatAed(value)}` : "AED ****";

  const chartOptions = useMemo(
    () => ({
      chart: {
        type: "bar",
        height: 330,
        toolbar: { show: false },
      },
      colors: ["#487FFF", "#F98C08", "#45B369"],
      plotOptions: {
        bar: {
          borderRadius: 4,
          columnWidth: "58%",
          horizontal: false,
        },
      },
      dataLabels: { enabled: false },
      stroke: { show: false },
      legend: {
        position: "top",
        horizontalAlign: "center",
        fontSize: "13px",
        fontWeight: 600,
        labels: { colors: "#98A2B3" },
        markers: {
          width: 10,
          height: 10,
          radius: 10,
        },
      },
      grid: {
        borderColor: "rgba(255, 255, 255, 0.12)",
        strokeDashArray: 3,
      },
      xaxis: {
        categories: chartData.categories,
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: {
          style: { colors: "#98A2B3", fontSize: "12px" },
        },
      },
      yaxis: {
        labels: {
          style: { colors: "#98A2B3", fontSize: "12px" },
          formatter: (value) =>
            showRevenueValues
              ? `AED ${Number(value).toLocaleString("en-US")}`
              : "****",
        },
      },
      tooltip: {
        shared: true,
        intersect: false,
        theme: "dark",
        y: {
          formatter: (value) =>
            showRevenueValues ? `AED ${formatAed(value)}` : "AED ****",
        },
      },
      noData: {
        text: "No financial data available",
        style: { color: "#98A2B3" },
      },
    }),
    [chartData.categories, showRevenueValues],
  );

  useEffect(() => {
    const fetchData = async () => {
      try {
        const revenue = await getMonthwiseRevenue();

        if (!Array.isArray(revenue)) {
          return;
        }

        const currentMonthIndex = new Date().getMonth();

        const totalRow = revenue.find(
          (item) => String(item?.month || "").toLowerCase() === "total",
        );

        const monthlyRows = revenue
          .filter((item) => {
            const monthIndex = MONTH_ORDER.indexOf(item?.month);
            return monthIndex !== -1 && monthIndex <= currentMonthIndex;
          })
          .sort(
            (first, second) =>
              MONTH_ORDER.indexOf(first.month) -
              MONTH_ORDER.indexOf(second.month),
          );

        const months = monthlyRows.map((item) => item.month);
        const revenueValues = monthlyRows.map((item) =>
          toAmount(item.total_revenue),
        );
        const payoutValues = monthlyRows.map((item) =>
          toAmount(
            item.teacher_payout ??
              item.total_teacher_payout ??
              item.teacher_payout_amount,
          ),
        );
        const profitValues = monthlyRows.map((item, index) => {
          const apiProfit = item.gross_profit;

          return apiProfit === null || apiProfit === undefined
            ? revenueValues[index] - payoutValues[index]
            : toAmount(apiProfit);
        });

        setChartData({
          series: [
            { name: "Total Revenue", data: revenueValues },
            { name: "Teacher Payout", data: payoutValues },
            { name: "Gross Profit", data: profitValues },
          ],
          categories: months,
        });

        const visibleRevenue = revenueValues.reduce(
          (total, amount) => total + amount,
          0,
        );
        const visiblePayout = payoutValues.reduce(
          (total, amount) => total + amount,
          0,
        );
        const visibleProfit = profitValues.reduce(
          (total, amount) => total + amount,
          0,
        );

        setFinancialTotals({
          revenue: totalRow ? toAmount(totalRow.total_revenue) : visibleRevenue,
          teacherPayout: totalRow
            ? toAmount(
                totalRow.teacher_payout ??
                  totalRow.total_teacher_payout ??
                  totalRow.teacher_payout_amount,
              )
            : visiblePayout,
          grossProfit: totalRow
            ? toAmount(totalRow.gross_profit)
            : visibleProfit,
        });
      } catch (error) {
        console.error("Error fetching monthly financial data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) {
    return (
      <div
        className="d-flex justify-content-center align-items-center"
        style={{ height: "300px" }}
      >
        <div
          style={{
            width: "48px",
            height: "48px",
            border: "6px solid #e0e0e0",
            borderTop: "6px solid #45B369",
            borderRadius: "50%",
            animation: "spin 1s linear infinite",
          }}
        />
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="col-xxl-8">
      <div className="card h-100 radius-8 border-0">
        <div className="card-body p-24">
          <div className="d-flex align-items-center flex-wrap gap-2 justify-content-between">
            <div>
              <h6 className="mb-2 fw-bold text-lg">Financial Performance</h6>
              <span className="text-sm fw-medium text-secondary-light">
                Monthly Revenue, Teacher Payout and Gross Profit
              </span>
            </div>

            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRevenueValues((previous) => !previous)}
                className="border-0 d-flex align-items-center justify-content-center"
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "50%",
                  background: "rgba(255,255,255,0.10)",
                  color: "#ffffff",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
                title={
                  showRevenueValues
                    ? "Hide financial values"
                    : "Show financial values"
                }
              >
                <i
                  className={
                    showRevenueValues
                      ? "ri-eye-off-line text-lg"
                      : "ri-eye-line text-lg"
                  }
                />
              </button>

              <span className="px-3 py-1 border border-secondary-light rounded-pill text-sm fw-medium text-secondary-light">
                Monthly
              </span>
            </div>
          </div>

          <div className="row g-3 mt-8">
            <div className="col-12 col-md-4">
              <div className="d-flex align-items-center gap-2 p-2 radius-8 border h-100">
                <span className="bg-neutral-100 w-44-px h-44-px text-xxl radius-8 d-flex justify-content-center align-items-center text-primary-600">
                  <Icon icon="uis:chart" className="icon" />
                </span>
                <div>
                  <span className="text-secondary-light text-sm fw-medium">
                    Total Revenue
                  </span>
                  <h6 className="text-md fw-semibold mb-0">
                    {secureAed(financialTotals.revenue)}
                  </h6>
                </div>
              </div>
            </div>

            <div className="col-12 col-md-4">
              <div className="d-flex align-items-center gap-2 p-2 radius-8 border h-100">
                <span className="bg-neutral-100 w-44-px h-44-px text-xxl radius-8 d-flex justify-content-center align-items-center text-warning-main">
                  <Icon icon="solar:wallet-money-bold" className="icon" />
                </span>
                <div>
                  <span className="text-secondary-light text-sm fw-medium">
                    Teacher Payout
                  </span>
                  <h6 className="text-md fw-semibold mb-0">
                    {secureAed(financialTotals.teacherPayout)}
                  </h6>
                </div>
              </div>
            </div>

            <div className="col-12 col-md-4">
              <div className="d-flex align-items-center gap-2 p-2 radius-8 border h-100">
                <span className="bg-neutral-100 w-44-px h-44-px text-xxl radius-8 d-flex justify-content-center align-items-center text-success-main">
                  <Icon icon="solar:chart-2-bold" className="icon" />
                </span>
                <div>
                  <span className="text-secondary-light text-sm fw-medium">
                    Gross Profit
                  </span>
                  <h6 className="text-md fw-semibold mb-0">
                    {secureAed(financialTotals.grossProfit)}
                  </h6>
                </div>
              </div>
            </div>
          </div>

          <div id="barChart" className="mt-24">
            <ReactApexChart
              options={chartOptions}
              series={chartData.series}
              type="bar"
              height={330}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default EarningStaticOne;
