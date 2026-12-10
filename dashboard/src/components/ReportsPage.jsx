import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, formatDateTime, formatDuration } from "../api";

const Icon = ({ pdf }) => <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill={pdf ? "#e5484d" : "#20a66a"} d="M5 2h10l4 4v16H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z"/><path d="M15 2v4h4M7 13h10M7 16h8" stroke="white" strokeWidth="1.5" fill="none"/></svg>;


// Build a lightweight PDF in the browser so the button downloads a file directly
// without opening the browser print dialog or requiring an additional dependency.
function downloadReportPdf({ rows, type, title, start, end }) {
  // Build a standards-compliant PDF. All text is converted to ASCII because
  // the built-in Helvetica font does not support arbitrary Unicode glyphs.
  const pageWidth = 842;
  const pageHeight = 595;
  const margin = 28;
  const headers = type === "sessions"
    ? ["S.No", "User ID", "User Name", "Project", "Date", "Login Time", "Logout Time", "Overall Duration"]
    : ["S.No", "User ID", "User Name", "Project", "Page Name", "Entry Time", "Exit Time", "Duration"];
  const widths = type === "sessions"
    ? [34, 65, 82, 105, 62, 125, 125, 105]
    : [34, 62, 82, 112, 90, 135, 135, 78];
  const tableWidth = widths.reduce((sum, width) => sum + width, 0);
  const scale = (pageWidth - margin * 2) / tableWidth;
  const colWidths = widths.map(width => width * scale);
  const ascii = value => String(value ?? "-")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "?");
  const pdfText = value => ascii(value)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
  const fmtDate = value => value ? new Date(value).toLocaleDateString() : "-";
  const fmtDateTime = value => value ? new Date(value).toLocaleString() : "-";
  const fmtDuration = value => {
    if (value === null || value === undefined || value === "") return "-";
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m ${seconds % 60}s`;
  };

  // Serial numbers continue across PDF pages (1, 2, 3, ...).
  const data = (rows || []).map((row, index) => type === "sessions"
    ? [index + 1, row.employee_id, row.employee_name || "-", row.application_name,
       fmtDate(row.login_timestamp), fmtDateTime(row.login_timestamp),
       fmtDateTime(row.logout_timestamp), fmtDuration(row.session_duration_seconds)]
    : [index + 1, row.employee_id, row.employee_name || "-", row.application_name,
       row.page_name, fmtDateTime(row.entry_timestamp),
       fmtDateTime(row.exit_timestamp), fmtDuration(row.page_duration_seconds)]);

  const rowsPerPage = 20;
  const chunks = [];
  for (let index = 0; index < data.length; index += rowsPerPage) {
    chunks.push(data.slice(index, index + rowsPerPage));
  }
  if (!chunks.length) chunks.push([]);

  const objects = [];
  const addObject = body => {
    objects.push(body);
    return objects.length;
  };
  const fontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pagesId = 2; // Reserved Pages-tree object; it is filled after page IDs are known.
  objects.push(null);

  const pageIds = [];
  chunks.forEach((chunk, pageIndex) => {
    const commands = [];
    const text = (x, y, size, value, bold = false) => {
      commands.push(`BT /F1 ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfText(value)}) Tj ET`);
    };
    const line = (x1, y1, x2, y2) => {
      commands.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
    };

    let y = pageHeight - 34;
    // Center the report heading horizontally on every PDF page.
    // Approximate Helvetica-Bold glyph widths (in 1/1000 em) for accurate placement.
    const boldWidths = {
      " ": 278, "!": 333, '"': 474, "#": 556, "$": 556, "%": 889, "&": 722,
      "'": 238, "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333,
      ".": 278, "/": 278, "0": 556, "1": 556, "2": 556, "3": 556, "4": 556,
      "5": 556, "6": 556, "7": 556, "8": 556, "9": 556, ":": 333, ";": 333,
      "<": 584, "=": 584, ">": 584, "?": 611, "@": 975, "A": 722, "B": 667,
      "C": 722, "D": 722, "E": 667, "F": 611, "G": 778, "H": 722, "I": 278,
      "J": 556, "K": 722, "L": 611, "M": 833, "N": 722, "O": 778, "P": 667,
      "Q": 778, "R": 722, "S": 556, "T": 611, "U": 722, "V": 667, "W": 944,
      "X": 667, "Y": 611, "Z": 611, "a": 556, "b": 611, "c": 556, "d": 611,
      "e": 556, "f": 333, "g": 611, "h": 611, "i": 278, "j": 278, "k": 556,
      "l": 278, "m": 889, "n": 611, "o": 611, "p": 611, "q": 611, "r": 389,
      "s": 556, "t": 333, "u": 611, "v": 556, "w": 778, "x": 556, "y": 556,
      "z": 500
    };
    const titleValue = ascii(title);
    const titleWidth = [...titleValue].reduce((sum, character) =>
      sum + (boldWidths[character] ?? 556), 0) * 15 / 1000;
    text((pageWidth - titleWidth) / 2, y, 15, titleValue, true);
    y -= 19;
    text(margin, y, 8, `Generated: ${new Date().toLocaleString()}   Date range: ${start || "All"} to ${end || "All"}`);
    y -= 20;

    commands.push("0.12 0.25 0.40 rg");
    commands.push(`${margin} ${(y - 4).toFixed(2)} ${pageWidth - margin * 2} 18 re f`);
    commands.push("1 1 1 rg");
    let x = margin;
    headers.forEach((header, index) => {
      text(x + 3, y + 1, 6.5, header, true);
      x += colWidths[index];
    });
    y -= 17;
    commands.push("0 0 0 rg 0.5 w");

    chunk.forEach(row => {
      x = margin;
      row.forEach((cell, index) => {
        const maxChars = Math.max(7, Math.floor((colWidths[index] - 7) / 3.6));
        let value = ascii(cell);
        if (value.length > maxChars) value = value.slice(0, maxChars - 3) + "...";
        text(x + 3, y + 2, 6.2, value);
        x += colWidths[index];
      });
      line(margin, y - 4, pageWidth - margin, y - 4);
      y -= 22;
    });

    // Page number footer on every PDF page.
    text(pageWidth - margin - 52, 18, 8, `Page ${pageIndex + 1} of ${chunks.length}`);

    const stream = commands.join("\n");
    const contentId = addObject(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
      `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  });

  objects[pagesId - 1] =
    `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  // PDF xref offsets are byte offsets, not JavaScript UTF-16 character offsets.
  // The generated document is ASCII-only, so each character is exactly one byte.
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index++) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `user_activity_${type}_report.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function ReportsPage({ applicationName = "" }) {
  const [type,setType]=useState("sessions"), [start,setStart]=useState(""), [end,setEnd]=useState("");
  const [employees,setEmployees]=useState([]), [selected,setSelected]=useState([]);
  const [rows,setRows]=useState([]), [total,setTotal]=useState(0), [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState(10);
  const [generated,setGenerated]=useState(false), [loading,setLoading]=useState(false), [error,setError]=useState("");
  const [employeeMenuOpen,setEmployeeMenuOpen]=useState(false);
  const [employeeMenuStyle,setEmployeeMenuStyle]=useState({});
  const employeePickerRef=useRef(null);
  const employeeMenuRef=useRef(null);

  const updateEmployeeMenuPosition=()=>{
    const rect=employeePickerRef.current?.getBoundingClientRect();
    if(!rect) return;
    const menuHeight=Math.min(280, Math.max(150, window.innerHeight-rect.bottom-16));
    const openAbove=window.innerHeight-rect.bottom < 220 && rect.top > 220;
    setEmployeeMenuStyle({
      position:"fixed", left:rect.left, width:rect.width,
      top:openAbove ? "auto" : rect.bottom+6,
      bottom:openAbove ? window.innerHeight-rect.top+6 : "auto",
      maxHeight:Math.min(280, openAbove ? rect.top-24 : window.innerHeight-rect.bottom-24)
    });
  };

  useEffect(()=>{
    if(!employeeMenuOpen) return;
    updateEmployeeMenuPosition();
    const closeOnOutside=(event)=>{
      if(employeePickerRef.current?.contains(event.target) || employeeMenuRef.current?.contains(event.target)) return;
      setEmployeeMenuOpen(false);
    };
    const closeOnEscape=(event)=>{ if(event.key==="Escape") setEmployeeMenuOpen(false); };
    window.addEventListener("resize",updateEmployeeMenuPosition);
    window.addEventListener("scroll",updateEmployeeMenuPosition,true);
    document.addEventListener("mousedown",closeOnOutside);
    document.addEventListener("keydown",closeOnEscape);
    return ()=>{
      window.removeEventListener("resize",updateEmployeeMenuPosition);
      window.removeEventListener("scroll",updateEmployeeMenuPosition,true);
      document.removeEventListener("mousedown",closeOnOutside);
      document.removeEventListener("keydown",closeOnEscape);
    };
  },[employeeMenuOpen,employees.length]);

  useEffect(()=>{
    setRows([]);setSelected([]);setPage(1);setGenerated(false);
    api.managementEmployees().then(r=>setEmployees((r.items||[]).filter(e=>!applicationName||e.application_name===applicationName)))
      .catch(e=>setError(e?.response?.data?.detail||"Unable to load employees."));
  },[applicationName]);

  const allSelected=employees.length>0&&selected.length===employees.length;
  const resetGeneratedReport=()=>{
    setGenerated(false);
    setRows([]);
    setTotal(0);
    setPage(1);
    setError("");
  };
  const toggleAll=()=>{
    setSelected(allSelected?[]:employees.map(e=>e.employee_id));
    resetGeneratedReport();
  };
  const toggle=id=>{
    setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);
    resetGeneratedReport();
  };

  async function loadReport(nextPage=1, requestedPageSize=pageSize){
    setLoading(true);setError("");
    try{
      const ids=selected.length?selected:employees.map(e=>e.employee_id);
      const params={application_name:applicationName||undefined,employee_ids:ids.join(","),
        date_from:start?new Date(`${start}T00:00:00`).toISOString():undefined,
        date_to:end?new Date(`${end}T23:59:59`).toISOString():undefined};
      // Fetch every matching server page once, then paginate locally. This guarantees
      // that changing pages replaces the visible rows instead of accumulating them.
      const endpoint=type==="sessions"?api.sessions:api.activities;
      const batchSize=type==="sessions"?500:1000;
      const first=await endpoint({...params,page:1,page_size:batchSize});
      const allItems=[...(first.items||[])];
      const totalCount=Number(first.total ?? allItems.length);
      const pageCount=Math.ceil(totalCount/batchSize);
      for(let serverPage=2;serverPage<=pageCount;serverPage++){
        const result=await endpoint({...params,page:serverPage,page_size:batchSize});
        allItems.push(...(result.items||[]));
      }
      setRows(allItems);
      setTotal(allItems.length);
      setPage(Math.min(Math.max(1,nextPage),Math.max(1,Math.ceil(allItems.length/requestedPageSize))));
      setGenerated(true);
    }catch(e){setError(e?.response?.data?.detail||e.message||"Unable to load report.");}
    finally{setLoading(false);}
  }
  async function exportExcel(){
    try{const ids=selected.length?selected:employees.map(e=>e.employee_id);
      await api.exportExcel({employee_ids:ids.join(","),application_name:applicationName||undefined,
        date_from:start?new Date(`${start}T00:00:00`).toISOString():undefined,
        date_to:end?new Date(`${end}T23:59:59`).toISOString():undefined,report_type:type});
    }catch(e){setError(e?.response?.data?.detail||"Excel export failed.");}
  }
  const pages=Math.max(1,Math.ceil(total/pageSize));
  const title=type==="sessions"?"Login Report":"Page Activity Report";
  const changePageSize=(value)=>{
    setPageSize(Number(value));
    setPage(1);
  };
  const visibleRows=rows.slice((page-1)*pageSize,page*pageSize);
  const getPageItems=()=>{
    if(pages<=7) return Array.from({length:pages},(_,i)=>i+1);
    if(page<=4) return [1,2,3,4,5,"...",pages];
    if(page>=pages-3) return [1,"...",pages-4,pages-3,pages-2,pages-1,pages];
    return [1,"...",page-1,page,page+1,"...",pages];
  };
  return <section className="content-page reports-page">
    <div className="page-heading"><h2>Reports</h2></div>
    <div className="panel report-filter-panel">
      <div className="section-heading"><h2>Filter By</h2></div>
      <div className="report-filter-grid">
        <label>Report Type<select value={type} onChange={e=>{setType(e.target.value);resetGeneratedReport();}}>
          <option value="sessions">Login Report</option><option value="pages">Page Activity Report</option></select></label>
        <label>Start Date<input type="date" value={start} onChange={e=>{setStart(e.target.value);resetGeneratedReport();}}/></label>
        <label>End Date<input type="date" value={end} onChange={e=>{setEnd(e.target.value);resetGeneratedReport();}}/></label>
        <div className="employee-picker">
          <span>Employees</span>
          <button ref={employeePickerRef} type="button" className={`employee-picker-trigger${employeeMenuOpen?" is-open":""}`}
            aria-haspopup="listbox" aria-expanded={employeeMenuOpen}
            onClick={()=>setEmployeeMenuOpen(open=>!open)}>
            <span>{!selected.length||allSelected?"All Employees":`${selected.length} employee${selected.length===1?"":"s"} selected`}</span>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5"/></svg>
          </button>
          {employeeMenuOpen && createPortal(
            <div ref={employeeMenuRef} className="employee-options employee-options-portal" style={employeeMenuStyle} role="group" aria-label="Select employees">
              <div className="employee-options-header">
                <span>Select employees</span>
                <button type="button" className="employee-options-close" onClick={()=>setEmployeeMenuOpen(false)} aria-label="Close employee list">×</button>
              </div>
              <label className="employee-option employee-select-all">
                <input type="checkbox" checked={allSelected} onChange={toggleAll}/>
                <span>Select all employees</span>
              </label>
              <div className="employee-options-list">
                {employees.map(e=><label className="employee-option" key={`${e.application_name}-${e.employee_id}`}>
                  <input type="checkbox" checked={selected.includes(e.employee_id)} onChange={()=>toggle(e.employee_id)}/>
                  <span className="employee-option-copy">{e.employee_name||e.employee_id}<small>{e.employee_id}</small></span>
                </label>)}
                {!employees.length&&<p className="employee-options-empty">No employees found for this project.</p>}
              </div>
              <div className="employee-options-footer">
                <span>{selected.length||employees.length} of {employees.length} selected</span>
                <button type="button" onClick={()=>setEmployeeMenuOpen(false)}>Done</button>
              </div>
            </div>,document.body
          )}
        </div>
      </div>
      <div className="report-actions"><button onClick={()=>loadReport(1)} disabled={loading||!employees.length}>{loading?"Loading...":"Generate Report"}</button></div>
    </div>
    {error&&<p className="error-message">{error}</p>}
    {generated&&<>
    <div className="report-download-actions">
      <button className="download-pdf-button" onClick={()=>downloadReportPdf({rows,type,title,start,end})} disabled={!rows.length}><Icon pdf/>Download PDF</button>
      <button className="download-excel-button" onClick={exportExcel} disabled={!generated||!total}><Icon/>Download Excel</button>
    </div>
    <div className="panel report-results" id="report-print-area">
      <div className="section-heading"><h2>{title}</h2><span>{total} records</span></div>
      <div className="table-wrap"><table><thead><tr>{type==="sessions"?
        <><th>User ID</th><th>User Name</th><th>Project</th><th>Date</th><th>Login Time</th><th>Logout Time</th><th>Overall Duration</th></>:
        <><th>User ID</th><th>User Name</th><th>Project</th><th>Date</th><th>Page Name</th><th>Entry Time</th><th>Exit Time</th><th>Duration</th></>}</tr></thead>
        <tbody>{visibleRows.map((r,i)=><tr key={type === "sessions" ? (r.session_id || `session-${i}`) : (r.page_visit_id || `page-visit-${i}`)}>
          <td>{r.employee_id}</td><td>{r.employee_name||"-"}</td><td>{r.application_name}</td>
          {type==="sessions"?<><td>{r.login_timestamp?new Date(r.login_timestamp).toLocaleDateString():"-"}</td><td>{formatDateTime(r.login_timestamp)}</td><td>{formatDateTime(r.logout_timestamp)}</td><td>{formatDuration(r.session_duration_seconds)}</td></>:
          <><td>{r.entry_timestamp?new Date(r.entry_timestamp).toLocaleDateString():"-"}</td><td>{r.page_name}</td><td>{formatDateTime(r.entry_timestamp)}</td><td>{formatDateTime(r.exit_timestamp)}</td><td>{formatDuration(r.page_duration_seconds)}</td></>}</tr>)}</tbody>
      </table>{!loading&&!rows.length&&<p className={`empty-state report-empty-state ${generated?"report-no-data":""}`}>{generated?"No Data Found.":"Choose filters and click Generate Report to view records."}</p>}</div>
      <div className="report-pagination">
        <label className="report-page-size" htmlFor="report-page-size">
          <select id="report-page-size" value={pageSize} onChange={e=>changePageSize(e.target.value)}>
            <option value="10">10</option><option value="25">25</option><option value="50">50</option><option value="100">100</option>
          </select>
          <span>Items per page</span>
        </label>
        <div className="report-pagination-right">
          <span className="report-pagination-range"> {total?(page-1)*pageSize+1:0}–{Math.min(page*pageSize,total)} / {total}</span>
          <nav className="report-page-navigation" aria-label="Report pages">
            <button type="button" className="report-page-arrow" aria-label="Previous page" disabled={page<=1||loading} onClick={()=>setPage(p=>Math.max(1,p-1))}>‹</button>
            {getPageItems().map((item,index)=>item==="..."?
              <span className="report-page-ellipsis" key={`ellipsis-${index}`}>…</span>:
              <button type="button" key={item} className={`report-page-number${page===item?" is-active":""}`} aria-current={page===item?"page":undefined} disabled={loading} onClick={()=>setPage(item)}>{item}</button>)}
            <button type="button" className="report-page-arrow" aria-label="Next page" disabled={page>=pages||loading} onClick={()=>setPage(p=>Math.min(pages,p+1))}>›</button>
          </nav>
        </div>
      </div>
    </div>
    </>}
  </section>;
}
