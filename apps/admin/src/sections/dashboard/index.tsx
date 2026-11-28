import Statistics from "./components/statistics";
import "./dashboard.css";

export default function Dashboard() {
  return (
    <div className="dashboard-page flex w-full flex-1 flex-col pb-8">
      <Statistics />
    </div>
  );
}
