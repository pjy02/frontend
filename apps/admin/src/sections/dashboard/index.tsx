import Statistics from "./components/statistics";
import "./dashboard.css";

export default function Dashboard() {
  return (
    <div className="dashboard-page v2-workspace flex w-full flex-1 flex-col">
      <Statistics />
    </div>
  );
}
