"use client";

import ConfigForm from "./config-form";
import { ProtocolForm } from "./protocol-form";

export default function Subscribe() {
  return <ProtocolForm configuration={<ConfigForm />} />;
}
