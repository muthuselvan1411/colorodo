import React, { useState, useEffect, useRef } from 'react';
import axios from "axios";
import { 
  Play, 
  Square, 
  Download, 
  ChevronDown, 
  ChevronRight, 
  Database, 
  CheckCircle2, 
  Loader2, 
  Settings2,
  MapPin,
  ExternalLink,
  FolderOpen,
  Trash2
} from 'lucide-react';

const api = axios.create({
  baseURL: "http://localhost:8000",
});

export default function ScraperApp() {
  const [isScraping, setIsScraping] = useState(false);
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState([]);
  const [resultsByCounty, setResultsByCounty] = useState({});
  const [expandedCounties, setExpandedCounties] = useState({});
  const [expandedAgencies, setExpandedAgencies] = useState({});
  const [scannedCount, setScannedCount] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const [withLeads, setWithLeads] = useState(false);
  
  const logsEndRef = useRef(null);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  // Load stats on page open and poll
  useEffect(() => {
    loadStats();

    const interval = setInterval(() => {
      loadStats();
    }, 15000);

    return () => clearInterval(interval);
  }, []);

  // Load agencies whenever the leads toggle changes
  useEffect(() => {
    loadAgencies();
  }, [withLeads]);

  const addLog = (message, type = 'info') => {
    setLogs(prev => [...prev, { id: Date.now() + Math.random(), message, type, time: new Date().toLocaleTimeString() }]);
  };

  const loadStats = async () => {
    try {
      const res = await api.get("/stats");
  
      setMatchCount(
        withLeads
          ? res.data.leads
          : res.data.found
      );
      setScannedCount(res.data.processed);
  
      if (res.data.processed > 0) {
        // Fix: Force 100% if backend says it's done, otherwise calculate
        if (res.data.is_running === false) {
          setProgress(100);
        } else {
          const p = Math.min(
            Math.round(
              (res.data.processed / 2800) * 100 // Estimate: ~2800 total agencies in CO
            ),
            99
          );
          setProgress(p);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };
  
  const loadAgencies = async () => {
    try {
      const endpoint =
        withLeads
          ? "/leads"
          : "/agencies";

      const res =
        await api.get(endpoint);

      const grouped = {};

      res.data.forEach((agency) => {

        if (!grouped[agency.county]) {
          grouped[agency.county] = [];
        }

        grouped[agency.county].push({
          id: agency.id,
          county: agency.county,
          name: agency.agency_name,
          url: agency.agency_url,

          status: withLeads
            ? "Lead"
            : "No solicitation for the last 18 months."
        });

      });

      setResultsByCounty(grouped);

    } catch (err) {
      console.error(err);
    }
  };
  
  const deleteAll = async () => {
    try {
      await api.delete("/agencies");
  
      setResultsByCounty({});
      setScannedCount(0);
      setMatchCount(0);
      setProgress(0);
  
      addLog("Database cleared", "system");
    } catch (err) {
      console.error(err);
    }
  };

  const startScraping = async () => {
    try {
      setIsScraping(true);
      setLogs([]);
      setProgress(0);
  
      addLog("Starting background extraction...", "system");
  
      // 1. Tell backend to start the background task
      await api.post(
          "/scrape",
          {
            with_leads: withLeads
          }
      );

      addLog(
        withLeads
          ? "Lead mode enabled"
          : "Agency mode enabled",
        "system"
      );
  
      // 2. Poll the backend every 2 seconds for updates
      const intervalId = setInterval(async () => {
        try {
          const statsRes = await api.get("/stats");
          
          setMatchCount(
            withLeads
              ? statsRes.data.leads
              : statsRes.data.found
          );
          setScannedCount(statsRes.data.processed);
          
          if (statsRes.data.processed > 0) {
             const p = Math.min(Math.round((statsRes.data.processed / 2800) * 100), 99);
             setProgress(p);
          }
          
          await loadAgencies();
  
          // Stop polling if the backend says it is finished
          if (statsRes.data.is_running === false) {
             clearInterval(intervalId);
             setIsScraping(false);
             setProgress(100);
             addLog("Extraction complete or manually stopped.", "success");
          }
        } catch (pollErr) {
          console.error("Polling error:", pollErr);
        }
      }, 2000);
  
    } catch (err) {
      console.error(err);
      addLog("Failed to contact server", "error");
      setIsScraping(false);
    }
  };

  const stopScraping = async () => {
    try {
      await api.post("/scrape/stop");
      addLog("Stop signal sent...", "warning");
      // Note: We don't need to manually clear the interval here 
      // because the next poll will see is_running === false and stop itself cleanly.
    } catch (err) {
      console.error(err);
    }
  };

  const toggleCountyExpand = (county) => {
    setExpandedCounties(prev => ({
      ...prev,
      [county]: !prev[county]
    }));
  };

  const toggleAgencyExpand = (id) => {
    setExpandedAgencies(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const downloadExcel = () => {
    const allResults = Object.values(resultsByCounty).flat();
    if (allResults.length === 0) return;
    
    const headers = ["County", "Agency Name", "Target URL", "Solicitation Status"];
    const csvContent = [
      headers.join(","),
      ...allResults.map(r => `"${r.county}","${r.name}","${r.url}","${r.status}"`)
    ].join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "ColoradoBids_Inactive_Agencies.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    addLog("Results exported to CSV successfully.", "system");
  };

  return (
    <div className="h-screen flex flex-col bg-[#f8fafc] text-slate-900 font-sans selection:bg-blue-200 overflow-hidden">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 shadow-[0_1px_3px_0_rgba(0,0,0,0.05)] shrink-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <h1 className="font-bold text-xl text-slate-800 tracking-tight">Colorado Counties</h1>
          </div>
          <div className="flex items-center space-x-4 text-sm font-medium">
             <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/50">
               <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                System Online
             </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6 overflow-hidden">
        
        {/* Controls and Progress Panel */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 shrink-0">
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-4">
            
            {/* Left Side Buttons */}
            <div className="flex gap-3 w-full sm:w-auto">
               <button
                 onClick={downloadExcel}
                 // Fix: Check if results object has keys instead of matchCount
                 disabled={Object.keys(resultsByCounty).length === 0}
                 className="flex w-full sm:w-auto items-center justify-center gap-2 px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-700 rounded-xl font-medium transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
               >
                 <Download className="w-4 h-4" /> Export CSV
               </button>
               <button
                 onClick={deleteAll}
                 className="flex w-full sm:w-auto items-center justify-center gap-2 px-5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 hover:border-rose-300 rounded-xl font-medium transition-all shadow-sm"
               >
                 <Trash2 className="w-4 h-4" /> Delete All
               </button>
            </div>
            
            {/* Right Side Buttons */}
            <div className="flex gap-3 w-full sm:w-auto items-center">

                <label
                  className="
                    flex
                    items-center
                    gap-2
                    px-4
                    py-2.5
                    bg-white
                    border
                    border-slate-200
                    rounded-xl
                    text-sm
                    font-medium
                    shadow-sm
                  "
                >
                  <input
                    type="checkbox"
                    checked={withLeads}
                    onChange={(e) =>
                      setWithLeads(
                        e.target.checked
                      )
                    }
                    className="w-4 h-4"
                  />

                  Include Leads
                </label>

                {!isScraping ? (
                  <button
                    onClick={startScraping}
                    className="
                      w-full sm:w-auto
                      flex
                      items-center
                      justify-center
                      gap-2
                      px-8
                      py-2.5
                      bg-blue-600
                      hover:bg-blue-700
                      text-white
                      rounded-xl
                      font-semibold
                      transition-all
                      shadow-sm
                      hover:shadow-md
                      active:scale-95
                    "
                  >
                    <Play
                      className="w-4 h-4"
                      fill="currentColor"
                    />
                    Run Scraper
                  </button>
                ) : (
                  <button
                    onClick={stopScraping}
                    className="
                      w-full sm:w-auto
                      flex
                      items-center
                      justify-center
                      gap-2
                      px-8
                      py-2.5
                      bg-red-600
                      hover:bg-red-700
                      text-white
                      rounded-xl
                      font-semibold
                      transition-all
                      shadow-sm
                      hover:shadow-md
                      active:scale-95
                    "
                  >
                    <Square
                      className="w-4 h-4"
                      fill="currentColor"
                    />
                    Stop Scan
                  </button>
                )}
              </div>
          </div>

          {/* Progress Bar */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex justify-between items-center mb-2">
              <span className="font-medium text-slate-600 text-sm flex items-center gap-2">
                {isScraping && <Loader2 className="w-4 h-4 animate-spin text-blue-600" />}
                {isScraping ? 'Extracting county directories...' : progress === 100 ? 'Extraction Complete' : 'System Ready'}
              </span>
              <span className="font-bold text-slate-800">{progress}%</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden shadow-inner">
              <div 
                className="bg-gradient-to-r from-blue-500 to-indigo-600 h-2.5 rounded-full transition-all duration-300 ease-out relative" 
                style={{ width: `${progress}%` }}
              >
                {isScraping && (
                  <div className="absolute top-0 left-0 bottom-0 right-0 bg-[linear-gradient(45deg,rgba(255,255,255,0.15)_25%,transparent_25%,transparent_50%,rgba(255,255,255,0.15)_50%,rgba(255,255,255,0.15)_75%,transparent_75%,transparent)] bg-[length:1rem_1rem] animate-[progress_1s_linear_infinite]"></div>
                )}
              </div>
            </div>
            <div className="flex justify-between mt-2 text-xs">
              <span className="text-slate-500">Agencies Scanned: <strong className="text-slate-700">{scannedCount}</strong></span>
              <span className="text-slate-500">Matches Found: <strong className="text-emerald-600">{matchCount}</strong></span>
            </div>
          </div>
        </div>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 min-h-0">
          
          {/* Left Column: Live Terminal Logs */}
          <div className="lg:col-span-1 bg-[#1e1e1e] rounded-2xl shadow-lg border border-slate-700 flex flex-col h-full overflow-hidden">
            <div className="bg-[#2d2d2d] px-4 py-3 border-b border-slate-700 flex items-center justify-between shrink-0">
              <h3 className="font-mono text-sm text-slate-300 flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-slate-400" /> Output Console
              </h3>
              <div className="flex space-x-2">
                <div className="w-3 h-3 rounded-full bg-[#ff5f56]"></div>
                <div className="w-3 h-3 rounded-full bg-[#ffbd2e]"></div>
                <div className="w-3 h-3 rounded-full bg-[#27c93f]"></div>
              </div>
            </div>
            <div className="p-4 flex-1 overflow-y-auto font-mono text-sm space-y-1.5 custom-scrollbar bg-[#1e1e1e]">
              {logs.length === 0 && (
                <div className="text-slate-500 italic">Ready to receive data stream...</div>
              )}
              {logs.map(log => {
                let textColor = 'text-slate-300';
                if (log.message.startsWith('=====')) textColor = 'text-purple-400 font-bold mt-2';
                else if (log.message.startsWith('Found')) textColor = 'text-slate-400';
                else if (log.message.startsWith('FOUND ->')) textColor = 'text-emerald-400';
                else if (log.message.startsWith('Matches:')) textColor = 'text-amber-400 font-bold mb-2';
                else if (log.type === 'error') textColor = 'text-rose-400';

                return (
                  <div key={log.id} className={`${textColor} break-all whitespace-pre-wrap leading-relaxed`}>
                    {log.message}
                  </div>
                );
              })}
              <div ref={logsEndRef} />
            </div>
          </div>

          {/* Right Column: Grouped Results Data */}
          <div className="lg:col-span-2 bg-white/50 rounded-2xl border border-slate-200 overflow-y-auto h-full custom-scrollbar p-1">
              {Object.keys(resultsByCounty).length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-8 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 m-1">
                  <div className="p-4 bg-white rounded-full shadow-sm border border-slate-100 mb-3">
                     <FolderOpen className="w-8 h-8 text-slate-300 stroke-[1.5]" />
                  </div>
                  <div>
                    <h3 className="text-[15px] font-semibold text-slate-600">No data extracted yet</h3>
                    <p className="text-xs mt-1 max-w-sm mx-auto leading-relaxed">Run the scraper to begin extraction. Results will appear here.</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 p-1">
                  {Object.entries(resultsByCounty).map(([countyName, agencies]) => {
                    const isCountyExpanded = expandedCounties[countyName] === true; // Strict default to closed
                    
                    return (
                      <div key={countyName} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        {/* County Header */}
                        <button 
                          onClick={() => toggleCountyExpand(countyName)}
                          className="w-full flex items-center justify-between p-4 bg-slate-50/80 hover:bg-slate-100/80 border-b border-slate-200 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-blue-100 text-blue-700 rounded-lg">
                               <MapPin className="w-4 h-4" />
                            </div>
                            <h2 className="text-[16px] font-bold text-slate-800">
                              {countyName} County
                            </h2>
                            <span className="ml-2 px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[11px] font-semibold">
                              {agencies.length} matched
                            </span>
                          </div>
                          <div className="text-slate-400">
                            {isCountyExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                          </div>
                        </button>
                        
                        {/* County Agencies List */}
                        {isCountyExpanded && (
                          <div className="p-4 space-y-2 bg-slate-50/30">
                            {agencies.length === 0 && (
                                <div className="text-sm text-slate-500 italic py-2">Scanning agencies in this county...</div>
                            )}
                            {agencies.map((result, index) => {
                              const isAgencyExpanded = expandedAgencies[result.id];
                              return (
                                <div key={result.id} className={`bg-white rounded-lg transition-all duration-200 ${isAgencyExpanded ? 'shadow-sm border border-slate-300' : 'border border-slate-200 hover:border-blue-300'}`}>
                                  {/* Agency Toggle Header */}
                                  <button 
                                    onClick={() => toggleAgencyExpand(result.id)}
                                    className="w-full flex items-center justify-between p-3 focus:outline-none group text-left"
                                  >
                                    <div className="flex items-center gap-3">
                                      <div className="flex flex-col items-center justify-center w-7 h-7 rounded-full bg-slate-100 text-slate-500 font-semibold text-[11px] shrink-0">
                                        {index + 1}
                                      </div>
                                      <div>
                                        <h3 className={`text-sm font-semibold transition-colors ${isAgencyExpanded ? 'text-slate-900' : 'text-slate-700 group-hover:text-blue-700'}`}>
                                          {result.name}
                                        </h3>
                                      </div>
                                    </div>
                                    <div className={`p-1 rounded-full shrink-0 transition-colors ${isAgencyExpanded ? 'bg-slate-100 text-slate-600' : 'text-slate-400 group-hover:bg-slate-50 group-hover:text-blue-600'}`}>
                                      {isAgencyExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                    </div>
                                  </button>
                                  
                                  {/* Agency Expanded Content */}
                                  <div 
                                    className={`transition-all duration-300 ease-in-out overflow-hidden ${
                                      isAgencyExpanded ? 'max-h-[500px] opacity-100 border-t border-slate-100' : 'max-h-0 opacity-0'
                                    }`}
                                  >
                                    <div className="p-4 bg-slate-50 rounded-b-lg border-t border-slate-100">
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                         {/* Status Section */}
                                         <div className="space-y-1.5">
                                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Status Found</span>
                                            <div className="flex items-center gap-2 p-2 rounded-md bg-emerald-50 border border-emerald-100 text-emerald-800">
                                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                                <span className="text-[13px] font-medium leading-none">"{result.status}"</span>
                                            </div>
                                         </div>
                                         
                                         {/* URL Section */}
                                         <div className="space-y-1.5 md:border-l md:border-slate-200 md:pl-4">
                                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Target Path</span>
                                            <a 
                                              href={result.url} 
                                              target="_blank" 
                                              rel="noreferrer"
                                              className="group flex items-center justify-between p-2 rounded-md bg-white border border-slate-200 hover:border-blue-300 hover:shadow-sm transition-all"
                                            >
                                              <div className="truncate text-[13px] text-slate-600 group-hover:text-blue-600 font-medium w-full">
                                                {result.url}
                                              </div>
                                              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500 shrink-0 ml-2" />
                                            </a>
                                         </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
      </main>

      {/* Global Styles */}
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes progress {
          0% { background-position: 1rem 0; }
          100% { background-position: 0 0; }
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(148, 163, 184, 0.4);
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(148, 163, 184, 0.6);
        }
        .bg-\\[\\#1e1e1e\\]::-webkit-scrollbar-thumb {
           background: rgba(255, 255, 255, 0.2);
        }
      `}} />
    </div>
  );
}