"use client";

import { Card, CardContent } from "@workspace/ui/components/card";
import { NetworkViewBar } from "@/sections/network/network-workbench-tabs";
import ConfigForm from "./config-form";
import { ProtocolForm } from "./protocol-form";

export default function Subscribe() {
  return (
    <div className="v2-workspace v2-view-enter">
      <NetworkViewBar />
      <div className="v2-scroll flex-1 space-y-5 p-4 sm:p-5">
        <Card className="admin-infrastructure-panel py-3">
          <CardContent>
            <ConfigForm />
          </CardContent>
        </Card>

        <ProtocolForm />
      </div>
    </div>
  );
}
