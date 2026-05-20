import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Layout } from "../components/layout";
import { Modal } from "../components/ui/modal";
import { Input, Textarea } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Plus, Pencil, Trash2, FileText, AlertTriangle } from "lucide-react";

const EMPTY = { customerId:"", passportNumber:"", nationality:"", expiryDate:"", notes:"" };

function daysUntilExpiry(dateStr: string) {
  const diff = new Date(dateStr).getTime() - new Date().getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export default function PassportsPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState<{open:boolean;editing:any|null}>({open:false,editing:null});
  const [form, setForm] = useState(EMPTY);
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery({ queryKey:["passports"], queryFn: async()=>(await api.passports.$get()).json() });
  const { data: custData } = useQuery({ queryKey:["customers"], queryFn: async()=>(await api.customers.$get()).json() });
  const customers = (custData as any)?.customers ?? [];

  const create = useMutation({
    mutationFn: async(body:any)=>(await api.passports.$post({json:body})).json(),
    onSuccess:()=>{ qc.invalidateQueries({queryKey:["passports"]}); closeModal(); },
  });
  const update = useMutation({
    mutationFn: async({id,body}:{id:number;body:any})=>(await api.passports[":id"].$put({param:{id:String(id)},json:body})).json(),
    onSuccess:()=>{ qc.invalidateQueries({queryKey:["passports"]}); closeModal(); },
  });
  const remove = useMutation({
    mutationFn: async(id:number)=>(await api.passports[":id"].$delete({param:{id:String(id)}})).json(),
    onSuccess:()=>qc.invalidateQueries({queryKey:["passports"]}),
  });

  const openCreate=()=>{setForm(EMPTY);setModal({open:true,editing:null});};
  const openEdit=(p:any)=>{setForm({customerId:String(p.customerId),passportNumber:p.passportNumber,nationality:p.nationality??"",expiryDate:p.expiryDate,notes:p.notes??""});setModal({open:true,editing:p});};
  const closeModal=()=>setModal({open:false,editing:null});
  const set=(k:string)=>(e:React.ChangeEvent<any>)=>setForm(f=>({...f,[k]:e.target.value}));

  const handleSubmit=(e:React.FormEvent)=>{
    e.preventDefault();
    const body={...form,customerId:parseInt(form.customerId)||0};
    modal.editing?update.mutate({id:modal.editing.id,body}):create.mutate(body);
  };

  const passports = (data as any)?.passports ?? [];
  const filtered = passports.filter((p:any) =>
    p.passportNumber.toLowerCase().includes(search.toLowerCase()) ||
    (customers.find((c:any)=>c.id===p.customerId)?.name??"").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Layout>
      <div className="p-6 max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2"><FileText size={20} style={{color:"var(--color-gold)"}}/><h1 className="text-xl font-bold" style={{color:"var(--color-text)"}}>Passport Records</h1></div>
          <Button onClick={openCreate} size="sm"><Plus size={14}/>Add Passport</Button>
        </div>
        <input placeholder="Search by passport # or customer..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full max-w-sm px-4 py-2 rounded-lg text-sm mb-6" style={{background:"var(--color-surface)",border:"1px solid var(--color-border)",color:"var(--color-text)",outline:"none"}}/>

        <div className="rounded-xl overflow-hidden" style={{border:"1px solid var(--color-border)"}}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{background:"var(--color-surface-2)"}}>
                {["Passport #","Customer","Nationality","Expiry Date","Days Left","Actions"].map(h=>(
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wide" style={{color:"var(--color-gold)",borderBottom:"1px solid var(--color-border)"}}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading?[...Array(4)].map((_,i)=><tr key={i}><td colSpan={6} className="px-4 py-3"><div className="h-4 rounded animate-pulse" style={{background:"var(--color-surface-2)"}}/></td></tr>)
              :filtered.length===0?<tr><td colSpan={6} className="text-center py-12 text-sm" style={{color:"var(--color-text-muted)"}}>No passport records found</td></tr>
              :filtered.map((p:any,i:number)=>{
                const cust=customers.find((c:any)=>c.id===p.customerId);
                const days=daysUntilExpiry(p.expiryDate);
                const isExpired=days<0;
                const isWarning=days>=0&&days<=90;
                return(
                <tr key={p.id} style={{background:i%2===0?"var(--color-surface)":"var(--color-navy-light)",borderBottom:"1px solid var(--color-border)"}}>
                  <td className="px-4 py-3 font-mono text-xs" style={{color:"var(--color-gold)"}}>{p.passportNumber}</td>
                  <td className="px-4 py-3 font-medium" style={{color:"var(--color-text)"}}>{cust?.name||`Customer #${p.customerId}`}</td>
                  <td className="px-4 py-3" style={{color:"var(--color-text-muted)"}}>{p.nationality||"—"}</td>
                  <td className="px-4 py-3" style={{color:isExpired?"var(--color-danger)":isWarning?"var(--color-warning)":"var(--color-text)"}}>{p.expiryDate}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {(isExpired||isWarning)&&<AlertTriangle size={12} style={{color:isExpired?"var(--color-danger)":"var(--color-warning)"}}/>}
                      <span style={{color:isExpired?"var(--color-danger)":isWarning?"var(--color-warning)":"var(--color-success)",fontWeight:600,fontSize:"13px"}}>
                        {isExpired?`Expired ${Math.abs(days)}d ago`:days===0?"Today":`${days} days`}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button onClick={()=>openEdit(p)} className="p-1.5 rounded hover:bg-white/10" style={{color:"var(--color-gold)"}}><Pencil size={14}/></button>
                      <button onClick={()=>remove.mutate(p.id)} className="p-1.5 rounded hover:bg-white/10" style={{color:"var(--color-danger)"}}><Trash2 size={14}/></button>
                    </div>
                  </td>
                </tr>
              )})}
            </tbody>
          </table>
        </div>

        <Modal open={modal.open} onClose={closeModal} title={modal.editing?"Edit Passport":"Add Passport Record"}>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="text-xs font-semibold uppercase tracking-wide block mb-1.5" style={{color:"var(--color-text-muted)"}}>Customer</label>
                <select required value={form.customerId} onChange={set("customerId")} style={{background:"var(--color-navy-light)",border:"1px solid var(--color-border)",color:"var(--color-text)",borderRadius:"8px",padding:"8px 12px",width:"100%",fontSize:"14px",outline:"none",fontFamily:"Poppins, sans-serif"}}>
                  <option value="">Select customer</option>
                  {customers.map((c:any)=><option key={c.id} value={String(c.id)} style={{background:"var(--color-navy-light)"}}>{c.name}</option>)}
                </select>
              </div>
              <Input label="Passport Number" required value={form.passportNumber} onChange={set("passportNumber")}/>
              <Input label="Nationality" value={form.nationality} onChange={set("nationality")}/>
              <Input label="Expiry Date" type="date" required value={form.expiryDate} onChange={set("expiryDate")}/>
            </div>
            <Textarea label="Notes" value={form.notes} onChange={set("notes")}/>
            <div className="flex gap-3 justify-end pt-2">
              <Button type="button" variant="ghost" onClick={closeModal}>Cancel</Button>
              <Button type="submit" loading={create.isPending||update.isPending}>{modal.editing?"Save Changes":"Add Record"}</Button>
            </div>
          </form>
        </Modal>
      </div>
    </Layout>
  );
}
