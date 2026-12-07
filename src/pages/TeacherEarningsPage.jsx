import React from "react";
import MasterLayout from "../masterLayout/MasterLayout";
import Breadcrumb from "../components/Breadcrumb";
import TeacherEarningsListLayer from "../components/TeacherEarningsListLayer";

export default function TeacherEarningsPage() {
  return (
    <MasterLayout>
      <Breadcrumb title="Teacher Earnings" />
      <TeacherEarningsListLayer />
    </MasterLayout>
  );
}
