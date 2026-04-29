import { useEffect, useMemo, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext";

function formatUsd(value) {
  return `$${(value || 0).toFixed(6)}`;
}

function avgCostPerQuery(row) {
  if (typeof row?.avg_cost_per_query_usd === "number") return row.avg_cost_per_query_usd;
  const spend = Number(row?.spend_usd ?? 0);
  const queries = Number(row?.queries ?? 0);
  if (!queries) return 0;
  return spend / queries;
}

function formatTime(ms) {
  if (!ms) return "--";
  return `${(ms / 1000).toFixed(2)}s`;
}

export default function CostDashboard() {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [modelFilter, setModelFilter] = useState("");
  const [sizeFilter, setSizeFilter] = useState("");
  const [runFilter, setRunFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [runningTests, setRunningTests] = useState(false);
  const [runSummary, setRunSummary] = useState(null);
  const [testModel, setTestModel] = useState("");
  const [testQueries, setTestQueries] = useState([
    "What was discussed about MATH 111?",
    "When was the latest meeting?",
    "Did APPC discuss ECON 103?",
    "Summarize the full year 2014 in detail, including major decisions and recurring themes.",
    "Summarize the full year 2017 in detail, including key courses and outcomes.",
    "Compare consecutive years 2014 and 2015 with major similarities and changes.",
    "Compare consecutive years 2016 and 2017 with focus on trends and policy shifts.",
    "Create a comprehensive summary for years 2013 through 2015 with major committee actions.",
    "Create a comprehensive summary for years 2016 through 2018 with long-term trends.",
    "Produce an executive-level summary across all available years in the dataset.",
  ]);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const { data: payload } = await api.getCostOverview(token, { model: modelFilter, size: sizeFilter, runId: runFilter });
      setData(payload);
    } catch (error) {
      console.error("Failed to load cost data:", error);
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token, modelFilter, sizeFilter, runFilter]);

  const modelOptions = useMemo(() => {
    if (!data?.by_model) return [];
    return data.by_model.map((item) => item.model_name).filter(Boolean);
  }, [data]);

  const handleRunTests = async () => {
    if (!token) return;
    const cleanedQueries = testQueries.map((q) => q.trim()).filter(Boolean);
    if (cleanedQueries.length === 0) {
      window.alert("Please provide at least one query.");
      return;
    }
    if (cleanedQueries.length > 10) {
      window.alert("You can run up to 10 queries at a time.");
      return;
    }
    setRunningTests(true);
    try {
      const { data: result } = await api.runCostTests(token, testModel, cleanedQueries);
      setRunSummary(result);
      await load();
    } catch (error) {
      console.error("Failed to run cost tests:", error);
    } finally {
      setRunningTests(false);
    }
  };

  const handleExportCsv = () => {
    if (!token) return;
    api.downloadCostCsv(token).then((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "ai_query_costs.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    }).catch((error) => {
      console.error("Failed to export csv:", error);
    });
  };

  const handleQueryChange = (index, value) => {
    setTestQueries((prev) => prev.map((q, i) => (i === index ? value : q)));
  };

  const activeQueryCount = testQueries.map((q) => q.trim()).filter(Boolean).length;
  const topModel = (data?.by_model || [])[0];

  return (
    <div className="flex h-[calc(100vh-3rem)] min-h-0 w-full flex-1 overflow-hidden">
      <section className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <div>
            <h1 className="text-lg font-semibold text-navy">AI Cost Dashboard</h1>
            <p className="text-sm text-gray-500">
              OpenRouter usage and per-query spend for chat responses. Configure up to 10 custom test queries below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={testModel}
              onChange={(e) => setTestModel(e.target.value)}
              placeholder="Test model (e.g. google/gemini-2.0-flash-001)"
              className="w-72 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={handleRunTests}
              disabled={runningTests}
              className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy/90 disabled:opacity-50"
            >
              {runningTests ? "Running 10 tests..." : "Run 10 Test Queries"}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="rounded-lg bg-G_orange px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-600"
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 border-b border-gray-100 px-5 py-3">
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All models</option>
            {modelOptions.map((modelName) => (
              <option key={modelName} value={modelName}>
                {modelName}
              </option>
            ))}
          </select>
          <select
            value={sizeFilter}
            onChange={(e) => setSizeFilter(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All query sizes</option>
            <option value="small">Small</option>
            <option value="large">Large</option>
          </select>
          <select
            value={runFilter}
            onChange={(e) => setRunFilter(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All runs</option>
            {(data?.by_run || []).map((run) => (
              <option key={run.test_run_id} value={run.test_run_id}>
                {new Date(run.last_timestamp).toLocaleString()} - {run.requested_model}
              </option>
            ))}
          </select>
        </div>

        {runSummary && (
          <div className="border-b border-gray-100 bg-blue-50 px-5 py-3 text-sm text-blue-900">
            Last Run {"->"} Completed: {runSummary.completed_queries} | Failed: {runSummary.failed_queries} | Model: {runSummary.requested_model || "default"} | Run Cost: {formatUsd(runSummary.run_total_spend_usd)}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 border-b border-gray-100 px-5 py-4 md:grid-cols-5">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="text-xs uppercase text-gray-500">Total Spend</p>
            <p className="text-lg font-semibold text-navy">{formatUsd(data?.totals?.total_spend_usd)}</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="text-xs uppercase text-gray-500">Avg / Query</p>
            <p className="text-lg font-semibold text-navy">{formatUsd(data?.totals?.avg_spend_usd)}</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="text-xs uppercase text-gray-500">Total Queries</p>
            <p className="text-lg font-semibold text-navy">{data?.totals?.total_queries || 0}</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="text-xs uppercase text-gray-500">Total Tokens</p>
            <p className="text-lg font-semibold text-navy">{data?.totals?.total_tokens || 0}</p>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
            <p className="text-xs uppercase text-blue-700">Top Cost Model</p>
            <p className="text-sm font-semibold text-navy">{topModel?.model_name || "No data"}</p>
            <p className="text-sm font-bold text-G_orange">{topModel ? formatUsd(topModel.spend_usd) : "--"}</p>
          </div>
        </div>

        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="mb-2 text-sm font-semibold text-gray-700">Model Cost & Tokens</h2>
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-3 py-2">Model</th>
                  <th className="px-3 py-2">Prompt Tokens</th>
                  <th className="px-3 py-2">Completion Tokens</th>
                  <th className="px-3 py-2">Total Tokens</th>
                  <th className="px-3 py-2">Avg Cost / Query (USD)</th>
                  <th className="px-3 py-2">Total Cost (USD)</th>
                </tr>
              </thead>
              <tbody>
                {(data?.by_model || []).map((row) => (
                  <tr key={`top-model-${row.model_name}`} className="border-t border-gray-100">
                    <td className="px-3 py-2">{row.model_name || "unknown"}</td>
                    <td className="px-3 py-2">{row.prompt_tokens ?? 0}</td>
                    <td className="px-3 py-2">{row.completion_tokens ?? 0}</td>
                    <td className="px-3 py-2">{row.total_tokens ?? 0}</td>
                    <td className="px-3 py-2">{formatUsd(avgCostPerQuery(row))}</td>
                    <td className="px-3 py-2">{formatUsd(row.spend_usd ?? 0)}</td>
                  </tr>
                ))}
                {(!data?.by_model || data.by_model.length === 0) && (
                  <tr>
                    <td className="px-3 py-3 text-sm text-gray-500" colSpan={6}>
                      No model data yet. Run test queries to populate costs.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <details className="border-b border-gray-100 px-5 py-4">
          <summary className="cursor-pointer text-sm font-semibold text-gray-700">
            Custom Test Queries (up to 10) - Active: {activeQueryCount}/10
          </summary>
          <p className="mt-2 text-xs text-gray-500">
            Use these prompts to compare model cost behavior. Keep a mix of short and long prompts for realistic estimates.
          </p>
          <div className="mt-3 grid gap-2">
            {testQueries.map((query, index) => (
              <textarea
                key={index}
                value={query}
                onChange={(e) => handleQueryChange(index, e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
                placeholder={`Query ${index + 1}`}
              />
            ))}
          </div>
        </details>

        <div className="flex-1 px-5 py-4">
          {loading ? (
            <p className="text-sm text-gray-500">Loading cost data...</p>
          ) : (
            <>
              <h2 className="mb-2 text-sm font-semibold text-gray-700">Model Breakdown</h2>
              <div className="mb-4 overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="px-3 py-2">Model</th>
                      <th className="px-3 py-2">Queries</th>
                      <th className="px-3 py-2">Avg Time</th>
                      <th className="px-3 py-2">Prompt Tokens</th>
                      <th className="px-3 py-2">Completion Tokens</th>
                      <th className="px-3 py-2">Total Tokens</th>
                      <th className="px-3 py-2">Avg Cost / Query (USD)</th>
                      <th className="px-3 py-2">Total Cost (USD)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.by_model || []).map((row) => (
                      <tr key={row.model_name} className="border-t border-gray-100">
                        <td className="px-3 py-2">{row.model_name}</td>
                        <td className="px-3 py-2">{row.queries ?? 0}</td>
                        <td className="px-3 py-2">{formatTime(row.avg_duration_ms)}</td>
                        <td className="px-3 py-2">{row.prompt_tokens ?? 0}</td>
                        <td className="px-3 py-2">{row.completion_tokens ?? 0}</td>
                        <td className="px-3 py-2">{row.total_tokens ?? 0}</td>
                        <td className="px-3 py-2">{formatUsd(avgCostPerQuery(row))}</td>
                        <td className="px-3 py-2">{formatUsd(row.spend_usd ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h2 className="mb-2 text-sm font-semibold text-gray-700">Recent Test Runs</h2>
              <div className="mb-4 overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="px-3 py-2">Run Timestamp</th>
                      <th className="px-3 py-2">Requested Model</th>
                      <th className="px-3 py-2">Queries</th>
                      <th className="px-3 py-2">Tokens</th>
                      <th className="px-3 py-2">Spend (USD)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.by_run || []).map((run) => (
                      <tr key={run.test_run_id} className="border-t border-gray-100">
                        <td className="px-3 py-2">{new Date(run.last_timestamp).toLocaleString()}</td>
                        <td className="px-3 py-2">{run.requested_model || "default"}</td>
                        <td className="px-3 py-2">{run.queries}</td>
                        <td className="px-3 py-2">{run.total_tokens}</td>
                        <td className="px-3 py-2">{formatUsd(run.spend_usd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h2 className="mb-2 text-sm font-semibold text-gray-700">Per Query Costs</h2>
              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="px-2 py-2">Timestamp</th>
                      <th className="px-2 py-2">Size</th>
                      <th className="px-2 py-2">Model</th>
                      <th className="px-2 py-2">Time</th>
                      <th className="px-2 py-2">Tokens</th>
                      <th className="px-2 py-2">Cost (USD)</th>
                      <th className="px-2 py-2">Query Preview</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.rows || []).map((row) => (
                      <tr key={row.record_id} className="border-t border-gray-100 align-top">
                        <td className="px-2 py-2 text-gray-500">{new Date(row.timestamp).toLocaleString()}</td>
                        <td className="px-2 py-2 uppercase">{row.query_size}</td>
                        <td className="px-2 py-2">{row.model_name || "unknown"}</td>
                        <td className="px-2 py-2 font-medium text-navy">{formatTime(row.duration_ms)}</td>
                        <td className="px-2 py-2">{row.total_tokens}</td>
                        <td className="px-2 py-2">{formatUsd(row.total_cost_usd)}</td>
                        <td className="px-2 py-2 text-gray-600">{row.query_preview}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
