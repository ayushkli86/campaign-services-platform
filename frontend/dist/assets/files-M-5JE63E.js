import{c as n}from"./index-Dniy-o1x.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const d=n("Upload",[["path",{d:"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",key:"ih7n3h"}],["polyline",{points:"17 8 12 3 7 8",key:"t8dd8p"}],["line",{x1:"12",x2:"12",y1:"3",y2:"15",key:"widbto"}]]),a=100*1024*1024,i=[".png",".jpg",".jpeg",".webp",".gif",".mp4",".mov",".webm",".mkv",".pdf",".doc",".docx",".xls",".xlsx",".csv",".txt",".zip",".psd",".ai"];function c(s){const t=[];return{valid:s.filter(e=>i.some(o=>e.name.toLowerCase().endsWith(o))?e.size===0?(t.push(`${e.name}: file is empty`),!1):e.size>a?(t.push(`${e.name}: exceeds the 100 MB limit`),!1):!0:(t.push(`${e.name}: file type is not allowed`),!1)),error:t.length?t.join(". "):null}}export{d as U,c as v};
