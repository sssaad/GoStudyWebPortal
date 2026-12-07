import React, { useEffect, useState } from "react";
import { getTeacherEarnings } from "../api/getTeacherEarnings";
import moment from "moment";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const columns = [
    "Registered Date",
    "Teacher",
    "Bookings",
    "Revenue made by Teachers for GoStudy",
    "Teacher Payout",
    "Profit Margin",
];
const money = (value) =>
    "AED " +
    value.toLocaleString("en-GB", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
const margin = (row) =>
    row.revenue ? (row.revenue - row.payout) / row.revenue : null;
const percent = (row) =>
    margin(row) === null ? "N/A" : (100 * margin(row)).toFixed(2) + "%";
function registeredDate(value) {
    if (!value) return "";
    const date = moment(value, "YYYY-MM-DD", true).locale("en");
    return date.isValid() ? date.format("DD MMM YYYY") : "";
}

const cells = (row) => [
    registeredDate(row.registered),
    row.teachername,
    row.bookings,
    money(row.revenue),
    money(row.payout),
    percent(row),
];

export default function TeacherEarningsListLayer() {
    const [rows, setRows] = useState([]);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);
    const [search, setSearch] = useState("");
    const [start, setStart] = useState("");
    const [end, setEnd] = useState("");
    const [page, setPage] = useState(1);
    useEffect(() => {
        const controller = new AbortController();
        setBusy(true);
        setError("");
        getTeacherEarnings(controller.signal)
            .then((data) => {
                if (!controller.signal.aborted)
                    setRows(
                        data.map((row) => ({
                            ...row,
                            bookings: Number(row.bookings),
                            revenue: Number(row.revenue),
                            payout: Number(row.payout),
                        }))
                    );
            })
            .catch((err) => {
                if (!controller.signal.aborted)
                    setError(err.response?.data?.message || err.message);
            })
            .finally(() => {
                if (!controller.signal.aborted) setBusy(false);
            });
        return () => controller.abort();
    }, [attempt]);

    const visible = rows.filter(
        (row) =>
            (row.teachername || "")
                .toLowerCase()
                .includes(search.trim().toLowerCase()) &&
            (!start || row.registered >= start) &&
            (!end || row.registered <= end)
    );
    const total = visible.reduce(
        (sum, row) => ({
            bookings: sum.bookings + row.bookings,
            revenue: sum.revenue + row.revenue,
            payout: sum.payout + row.payout,
        }),
        { bookings: 0, revenue: 0, payout: 0 }
    );
    const summary = { ...total, teachername: "Total" };
    const ready = !busy && !error && visible.length > 0;
    const pageSize = 10;
    const pages = Math.max(1, Math.ceil(visible.length / pageSize));
    const current = Math.min(page, pages);
    const first = (current - 1) * pageSize;
    const pageRows = visible.slice(first, first + pageSize);
    function changeFilter(setter, value) {
        setter(value);
        setPage(1);
    }
    function excel() {
        const data = [...visible, summary];
        const sheet = XLSX.utils.aoa_to_sheet([
            columns,
            ...data.map((row) => [
                registeredDate(row.registered),
                row.teachername,
                row.bookings,
                row.revenue,
                row.payout,
                margin(row) ?? "N/A",
            ]),
        ]);
        data.forEach((row, i) => {
            for (const col of ["D", "E"])
                sheet[col + (i + 2)].z = '"AED" #,##0.00';
            if (margin(row) !== null) sheet["F" + (i + 2)].z = "0.00%";
        });
        sheet["!cols"] = [18, 32, 12, 28, 23, 16].map((wch) => ({ wch }));
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, sheet, "Teacher Earnings");
        XLSX.writeFile(book, "Teacher_Earnings.xlsx");
    }
    function pdf() {
        const doc = new jsPDF({ orientation: "landscape" });
        doc.text("Teacher Earnings", 14, 16);
        autoTable(doc, {
            startY: 22,
            head: [columns],
            body: [...visible, summary].map(cells),
        });
        doc.save("Teacher_Earnings.pdf");
    }
    return (
        <section className="card p-24">
            <header className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <h5 className="mb-0">Teacher Earnings</h5>
                <div className="d-flex gap-2">
                    <button
                        className="btn btn-success btn-sm px-3"
                        disabled={!ready}
                        onClick={excel}
                    >
                        Excel Export
                    </button>
                    <button
                        className="btn btn-danger btn-sm px-3"
                        disabled={!ready}
                        onClick={pdf}
                    >
                        PDF Export
                    </button>
                </div>
            </header>
            <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
                <label>
                    Teacher
                    <input
                        className="form-control"
                        placeholder="Search by name"
                        value={search}
                        onChange={(e) =>
                            changeFilter(setSearch, e.target.value)
                        }
                    />
                </label>
                <label>
                    Registered from
                    <input
                        type="date"
                        className="form-control"
                        max={end || undefined}
                        value={start}
                        onChange={(e) => changeFilter(setStart, e.target.value)}
                    />
                </label>
                <label>
                    Registered to
                    <input
                        type="date"
                        className="form-control"
                        min={start || undefined}
                        value={end}
                        onChange={(e) => changeFilter(setEnd, e.target.value)}
                    />
                </label>
                <button
                    className="btn btn-outline-secondary"
                    onClick={() => {
                        setSearch("");
                        setStart("");
                        setEnd("");
                        setPage(1);
                    }}
                >
                    Reset
                </button>
            </div>
            {busy ? (
                <p role="status">Loading teacher earnings…</p>
            ) : error ? (
                <div role="alert">
                    {error}{" "}
                    <button
                        className="btn btn-outline-primary"
                        onClick={() => setAttempt((n) => n + 1)}
                    >
                        Retry
                    </button>
                </div>
            ) : (
                <>
                    <div className="row g-3 mb-4">
                        {[
                            [
                                "Bookings",
                                total.bookings.toLocaleString("en-GB"),
                            ],
                            ["Total Revenue made by Teachers for GoStudy", money(total.revenue)],
                            [
                                "Total Teacher Payout",
                                money(total.payout),
                            ],
                            ["Profit Margin", percent(total)],
                        ].map(([label, value]) => (
                            <div
                                key={label}
                                className="col-12 col-sm-6 col-xl-3"
                            >
                                <div className="border rounded-3 p-3 h-100 bg-neutral-50">
                                    <div className="small text-secondary-light mb-1">
                                        {label}
                                    </div>
                                    <strong className="fs-5 text-primary-light">
                                        {value}
                                    </strong>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="table-responsive" style={{ maxHeight: "50vh", overflow: "auto" }}>
                        <table className="table bordered-table mb-0" style={{ minWidth: "1100px" }}>
                            <thead>
                                <tr>
                                    {columns.map((label, i) => (
                                        <th
                                            className={i >= 2 ? "text-end" : ""}
                                            key={label}
                                            scope="col"
                                        >
                                            {label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {pageRows.map((row) => (
                                    <tr key={row.teacherid}>
                                        {cells(row).map((value, i) => (
                                            <td
                                                className={
                                                    i === 3
                                                        ? "text-center text-nowrap"
                                                        : i >= 2
                                                            ? "text-end text-nowrap"
                                                            : ""
                                                }
                                                key={columns[i]}
                                            >
                                                {value}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                                {!visible.length && (
                                    <tr>
                                        <td colSpan={columns.length}>
                                            No teachers match these filters.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="d-flex justify-content-between align-items-center mt-3 flex-wrap gap-2">
                        <span
                            aria-live="polite"
                            className="small text-secondary-light"
                        >
                            Showing {visible.length ? first + 1 : 0} to{" "}
                            {first + pageRows.length} of {visible.length}{" "}
                            entries
                        </span>
                        <nav
                            className="d-flex align-items-center gap-2"
                            aria-label="Teacher earnings pages"
                        >
                            <button
                                className="btn btn-outline-secondary btn-sm px-3"
                                disabled={current <= 1}
                                onClick={() => setPage(current - 1)}
                            >
                                Previous
                            </button>
                            <span className="fw-medium text-nowrap">
                                Page {current} of {pages}
                            </span>
                            <button
                                className="btn btn-outline-secondary btn-sm px-3"
                                disabled={current >= pages}
                                onClick={() => setPage(current + 1)}
                            >
                                Next
                            </button>
                        </nav>
                    </div>
                </>
            )}
        </section>
    );
}
