'use client';
import type { KeyboardEvent } from 'react';
import { fmtDate, fmtValue } from '../lib/report/store';
import { axisLabels, chartDomain, type TrendPoint } from '../lib/report/trend';

type Props = { name: string; unit: string; decimals: number; points: TrendPoint[]; onSelect: (id:string)=>void };
export default function TrendChart({name,unit,decimals,points,onSelect}:Props) {
 if(!points.length)return <section className="lx-trend-chart"><h2>{name} over time</h2><p>No confirmed, comparable values are available for this marker.</p></section>;
 const W=1000,H=340,L=65,R=35,T=30,B=54,base=H-B;
 const {min,max}=chartDomain(points), y=(v:number)=>T+(max-v)/(max-min)*(base-T);
 const ticks=axisLabels(min,max,decimals);
 const x=(i:number)=>points.length===1?(L+W-R)/2:L+i*(W-L-R)/(points.length-1);
 const xy=points.map((p,i)=>({x:x(i),y:y(p.result.value)}));
 const latest=points[points.length-1], ref=latest.result;
 const hasRange=ref.rangeSource==='report'&&(ref.low!==null||ref.high!==null);
 const minRange=ref.low===null?min:Math.max(min,ref.low),maxRange=ref.high===null?max:Math.min(max,ref.high);
 const line=xy.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
 const area=points.length>1?`${line} L${xy[xy.length-1].x} ${base} L${xy[0].x} ${base} Z`:'';
 const difference=latest.result.value-points[0].result.value;
 const changed=points.length>1?(difference===0?'The latest value is unchanged from the first shown.':`The latest value is ${difference>0?'higher':'lower'} than the first shown by ${fmtValue(Math.abs(difference),unit,decimals)} ${unit}.`):'One confirmed result is available. Add another report to see a trend.';
 const referenceText=hasRange?`${ref.low===null?'':`from ${fmtValue(ref.low,unit,decimals)}`}${ref.low!==null&&ref.high!==null?' ':''}${ref.high===null?'':`to ${fmtValue(ref.high,unit,decimals)}`} ${unit}`:'No verified reference range is available in the latest report.';
 const onKey=(e:KeyboardEvent<SVGGElement>,id:string)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(id)}};
 return <section className="lx-trend-chart" aria-labelledby="trend-title">
  <div className="lx-trend-header"><div><span className="lx-trend-kicker">CONFIRMED REPORT HISTORY</span><h2 id="trend-title">{name} <span>· last {points.length} report{points.length===1?'':'s'}</span></h2><p>Results in {unit}; reports are equally spaced. Select a point to open its report.</p></div><div className="lx-trend-legend">{hasRange&&<span><i className="legend-band"/> Latest report range</span>}<span><i className="legend-first"/> First shown</span><span><i className="legend-line"/> Your results</span></div></div>
  <div className="lx-trend-scroll"><svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${name} chart. ${points.map(p=>`${fmtDate(p.date)}: ${fmtValue(p.result.value,unit,decimals)} ${unit}`).join('; ')}. ${referenceText}`}>
   <defs><linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5d6266" stopOpacity=".22"/><stop offset="1" stopColor="#5d6266" stopOpacity="0"/></linearGradient></defs>
   {[0,1,2,3].map(i=>{const value=max-(max-min)*i/3;const yy=y(value);return <g key={i}><line x1={L} x2={W-R} y1={yy} y2={yy} stroke="#dcdfdc" strokeWidth="1"/><text x={L-12} y={yy+4} textAnchor="end" className="lx-trend-axis">{ticks[i]}</text></g>})}
   {hasRange&&maxRange>=minRange&&<rect x={L} y={y(maxRange)} width={W-L-R} height={Math.max(0,y(minRange)-y(maxRange))} fill="#d5eadb" opacity=".8"/>}
   <line x1={L} x2={W-R} y1={xy[0].y} y2={xy[0].y} stroke="#9ca3a8" strokeWidth="1.5" strokeDasharray="5 6"/>
   {area&&<path d={area} fill="url(#trend-fill)"/>}{points.length>1&&<path d={line} fill="none" stroke="#111417" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>}
   <line x1={xy[xy.length-1].x} x2={xy[xy.length-1].x} y1={xy[xy.length-1].y} y2={base} stroke="#ff9aa3" strokeWidth="1" strokeDasharray="5 6"/>
   {points.map((p,i)=><g key={p.id} role="button" tabIndex={0} className="lx-trend-point" aria-label={`${fmtDate(p.date)}, ${fmtValue(p.result.value,unit,decimals)} ${unit}; open ${p.fileName}`} onClick={()=>onSelect(p.id)} onKeyDown={e=>onKey(e,p.id)}><title>{`${fmtDate(p.date)} · ${fmtValue(p.result.value,unit,decimals)} ${unit} · ${p.fileName}`}</title><circle cx={xy[i].x} cy={xy[i].y} r={i===points.length-1?9:6} fill={i===points.length-1?'#ff4d5e':'#fff'} stroke={i===points.length-1?'#fff':'#111417'} strokeWidth={i===points.length-1?4:2}/><circle cx={xy[i].x} cy={xy[i].y} r="16" fill="transparent"/><text x={xy[i].x} y={H-20} textAnchor="middle" className="lx-trend-axis">{fmtDate(p.date)}</text></g>)}
   <g aria-hidden="true" pointerEvents="none"><rect x={Math.max(L,Math.min(W-R-84,xy[xy.length-1].x-42))} y={Math.max(2,xy[xy.length-1].y-42)} width="84" height="27" rx="13.5" fill="#111417"/><text x={Math.max(L,Math.min(W-R-84,xy[xy.length-1].x-42))+42} y={Math.max(2,xy[xy.length-1].y-42)+18} textAnchor="middle" fill="#fff" fontSize="13" fontWeight="600">{fmtValue(latest.result.value,unit,decimals)}</text></g>
  </svg></div><div className="lx-trend-summary"><span>{changed}</span><strong>{fmtValue(latest.result.value,unit,decimals)} {unit} <small>latest</small></strong></div><p className="lx-trend-reference">{hasRange?`Shaded range: ${referenceText}, from the latest report. Lab ranges can differ between reports.`:referenceText} Values and dates must be verified against each report.</p>
 </section>;
}
