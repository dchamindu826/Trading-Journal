import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, Home, History, BookOpen, Layers, CheckSquare,
  TrendingUp, TrendingDown, DollarSign, X, CheckCircle, 
  ArrowUpRight, ArrowDownRight, Calendar, Clock, Image as ImageIcon, Upload
} from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid 
} from 'recharts';
import { client, urlFor } from './lib/sanity'; // Ensure this file exists

// අංක ලස්සනට කවුන්ට් වෙන්න පොඩි කෑල්ලක්
const Counter = ({ value, prefix = "", suffix = "" }) => {
  const nodeRef = React.useRef();
  useEffect(() => {
    const node = nodeRef.current;
    const controls = {
        val: 0
    };
    const target = typeof value === 'number' ? value : parseFloat(value);
    
    // Simple animation logic without heavy libraries
    let startTimestamp = null;
    const duration = 1500; // 1.5 seconds

    const step = (timestamp) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const currentVal = progress * target;
      
      if(node) {
          node.textContent = `${prefix}${currentVal.toFixed(2)}${suffix}`;
      }
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
  }, [value]);

  return <span ref={nodeRef} />;
};

// --- UTILITY COMPONENTS ---

const GlassCard = ({ children, className = "", onClick }) => (
  <motion.div 
    whileHover={{ scale: 1.01 }}
    whileTap={onClick ? { scale: 0.98 } : {}}
    onClick={onClick}
    className={`bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-2xl p-5 shadow-2xl ${onClick ? 'cursor-pointer hover:border-emerald-500/30' : ''} ${className}`}
  >
    {children}
  </motion.div>
);

const Badge = ({ type, text }) => {
  const colors = {
    Win: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
    Loss: "bg-rose-500/20 text-rose-400 border-rose-500/30",
    BE: "bg-indigo-500/20 text-indigo-400 border-indigo-500/30",
    Buy: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    Sell: "bg-orange-500/20 text-orange-400 border-orange-500/30"
  };
  return (
    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${colors[text] || colors[type] || 'bg-slate-700 text-white'}`}>
      {text.toUpperCase()}
    </span>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [showModal, setShowModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(null);
  
  // Data State
  const [trades, setTrades] = useState([]);
  const [setups, setSetups] = useState([]);
  const [rules, setRules] = useState([]);
  const [confirmations, setConfirmations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const initialFormState = {
    pair: '', type: 'Buy', result: 'Win', pnl: '', date: new Date().toISOString().split('T')[0], time: '', 
    reason: '', setupUsed: '', rulesFollowed: [], confirmations: [],
    beforeImage: null, afterImage: null 
  };
  const [formData, setFormData] = useState(initialFormState);

  // --- DATA FETCHING ---
  const fetchData = async () => {
    try {
      // Fetch Trades with expanded references
      const tradeQuery = `*[_type == "trade"] | order(date desc, time desc) {
        _id, pair, type, result, pnl, date, time, reason,
        beforeImage, afterImage,
        setupUsed->{title},
        rulesFollowed[]->{title},
        confirmations[]->{title}
      }`;
      const setupQuery = `*[_type == "setup"]{_id, title}`;
      const ruleQuery = `*[_type == "rule"]{_id, title}`;
      const confQuery = `*[_type == "confirmation"]{_id, title}`;

      const [tData, sData, rData, cData] = await Promise.all([
        client.fetch(tradeQuery),
        client.fetch(setupQuery),
        client.fetch(ruleQuery),
        client.fetch(confQuery)
      ]);

      setTrades(tData);
      setSetups(sData);
      setRules(rData);
      setConfirmations(cData);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // --- IMAGE UPLOAD HELPER ---
  const uploadImage = async (file) => {
    if (!file) return null;
    const asset = await client.assets.upload('image', file, { filename: file.name });
    return { _type: 'image', asset: { _type: 'reference', _ref: asset._id } };
  };

  // --- FORM HANDLERS ---
  const handleCheckbox = (field, id) => {
    setFormData(prev => {
      const list = prev[field];
      return {
        ...prev,
        [field]: list.includes(id) ? list.filter(item => item !== id) : [...list, id]
      };
    });
  };

  const handleFileChange = (e, field) => {
    const file = e.target.files[0];
    if (file) setFormData({ ...formData, [field]: file });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      // 1. Upload Images first
      const beforeAsset = await uploadImage(formData.beforeImage);
      const afterAsset = await uploadImage(formData.afterImage);

      // 2. Prepare Document
      const doc = {
        _type: 'trade',
        pair: formData.pair.toUpperCase(),
        type: formData.type,
        result: formData.result,
        pnl: parseFloat(formData.pnl),
        date: formData.date,
        time: formData.time,
        reason: formData.reason,
        setupUsed: formData.setupUsed ? { _type: 'reference', _ref: formData.setupUsed } : null,
        rulesFollowed: formData.rulesFollowed.map(id => ({ _type: 'reference', _ref: id, _key: id })),
        confirmations: formData.confirmations.map(id => ({ _type: 'reference', _ref: id, _key: id })),
        beforeImage: beforeAsset,
        afterImage: afterAsset,
      };

      // 3. Send to Sanity
      await client.create(doc);
      
      // Reset & Refresh
      setFormData(initialFormState);
      setShowModal(false);
      fetchData();
      alert("Trade Saved Successfully!");
    } catch (error) {
      console.error("Submission failed:", error);
      alert("Failed to save trade. Check console.");
    } finally {
      setSubmitting(false);
    }
  };

  // --- DASHBOARD MATH ---
  const totalPnL = trades.reduce((acc, t) => acc + (t.pnl || 0), 0);
  
  // Weekly & Monthly Filter Logic
  const now = new Date();
  const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
  const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const weeklyTrades = trades.filter(t => new Date(t.date) >= startOfWeek);
  const monthlyTrades = trades.filter(t => new Date(t.date) >= startOfMonth);

  const calculateWinRate = (data) => {
    if (!data.length) return 0;
    const wins = data.filter(t => t.result === 'Win').length;
    return ((wins / data.length) * 100).toFixed(1);
  };

  // Chart Data (Chronological)
  const chartData = [...trades].reverse().map(t => ({
    name: t.date,
    value: t.pnl
  }));

  // --- UI RENDERERS ---

  const renderDashboard = () => {
    // --- ADVANCED CALCULATIONS ---
    const totalPnL = trades.reduce((acc, t) => acc + (t.pnl || 0), 0);
    const winTrades = trades.filter(t => t.result === 'Win').length;
    const totalTradesCount = trades.length;
    const winRate = totalTradesCount > 0 ? ((winTrades / totalTradesCount) * 100) : 0;
    
    // Profit Factor Calculation (Gross Win / Gross Loss)
    const grossWin = trades.filter(t => t.pnl > 0).reduce((acc, t) => acc + t.pnl, 0);
    const grossLoss = Math.abs(trades.filter(t => t.pnl < 0).reduce((acc, t) => acc + t.pnl, 0));
    const profitFactor = grossLoss === 0 ? grossWin : (grossWin / grossLoss);

    // Equity Curve Logic (වැදගත්ම දේ - Account Growth එක)
    let runningBalance = 0;
    const equityData = [...trades].reverse().map(t => {
        runningBalance += t.pnl;
        return {
            date: t.date, // Format date nicely if needed
            balance: runningBalance,
            pnl: t.pnl
        };
    });

    return (
      <div className="space-y-8 pb-24 relative">
        {/* Background Glow Effects */}
        <div className="fixed top-20 left-0 w-72 h-72 bg-emerald-500/10 rounded-full blur-[100px] pointer-events-none" />
        <div className="fixed bottom-20 right-0 w-72 h-72 bg-blue-500/10 rounded-full blur-[100px] pointer-events-none" />

        {/* 1. TOP STATS GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Net Profit Card */}
          <GlassCard className="relative overflow-hidden group">
            <div className="absolute right-0 top-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <DollarSign size={80} />
            </div>
            <div className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Net Profit</div>
            <div className={`text-3xl font-black flex items-center gap-1 ${totalPnL >= 0 ? 'text-emerald-400 drop-shadow-[0_0_10px_rgba(52,211,153,0.4)]' : 'text-rose-400'}`}>
               <Counter value={totalPnL} prefix="$" />
            </div>
            <div className="text-xs text-slate-500 mt-2 font-medium">
                {trades.length} Total Trades
            </div>
          </GlassCard>

          {/* Win Rate Card */}
          <GlassCard className="relative overflow-hidden group">
             <div className="absolute right-0 top-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <TrendingUp size={80} />
            </div>
            <div className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Win Rate</div>
            <div className="text-3xl font-black text-blue-400 drop-shadow-[0_0_10px_rgba(96,165,250,0.4)]">
                <Counter value={winRate} suffix="%" />
            </div>
            <div className="w-full bg-slate-800 h-1.5 mt-3 rounded-full overflow-hidden">
                <motion.div 
                    initial={{ width: 0 }} 
                    animate={{ width: `${winRate}%` }} 
                    transition={{ duration: 1.5, ease: "easeOut" }}
                    className="h-full bg-blue-500" 
                />
            </div>
          </GlassCard>

          {/* Profit Factor Card */}
          <GlassCard className="relative overflow-hidden group">
             <div className="absolute right-0 top-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <Layers size={80} />
            </div>
            <div className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Profit Factor</div>
            <div className={`text-3xl font-black ${profitFactor >= 2 ? 'text-purple-400' : 'text-slate-200'}`}>
                <Counter value={profitFactor} />
            </div>
            <div className="text-xs text-slate-500 mt-2">
                Target: 2.0+ <span className="text-emerald-500 ml-1">(Excellent)</span>
            </div>
          </GlassCard>

           {/* Streak / Recent Info Card */}
           <GlassCard className="flex flex-col justify-center items-center bg-gradient-to-br from-slate-900 to-slate-800 border-emerald-500/20">
             <div className="text-center">
                <div className="text-emerald-400 font-bold text-sm mb-1">BEST TRADE</div>
                <div className="text-2xl font-black text-white">
                    +${Math.max(...trades.map(t => t.pnl), 0).toFixed(2)}
                </div>
             </div>
             <div className="w-full h-[1px] bg-white/10 my-2"></div>
             <div className="text-center">
                <div className="text-rose-400 font-bold text-sm mb-1">WORST TRADE</div>
                <div className="text-xl font-bold text-slate-300">
                    ${Math.min(...trades.map(t => t.pnl), 0).toFixed(2)}
                </div>
             </div>
          </GlassCard>
        </div>

        {/* 2. ADVANCED CHART (EQUITY CURVE) */}
        <GlassCard className="h-96 p-0 overflow-hidden flex flex-col">
          <div className="p-5 border-b border-white/5 flex justify-between items-center bg-slate-900/50">
            <h3 className="text-sm font-bold text-slate-300 flex items-center gap-2">
                <TrendingUp size={16} className="text-emerald-400"/> Account Growth Curve
            </h3>
            <div className="flex gap-2">
                <span className="text-[10px] bg-slate-800 px-2 py-1 rounded text-slate-400 border border-white/5">Linear Scale</span>
            </div>
          </div>
          
          <div className="flex-1 w-full min-h-0">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={equityData} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
                <defs>
                    <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                <Tooltip 
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', boxShadow: '0 10px 30px -10px rgba(0,0,0,0.8)' }}
                    itemStyle={{ color: '#10b981', fontWeight: 'bold' }}
                    labelStyle={{ color: '#64748b', fontSize: '12px', marginBottom: '5px' }}
                    formatter={(value) => [`$${value.toFixed(2)}`, "Balance"]}
                />
                <Area 
                    type="monotone" 
                    dataKey="balance" 
                    stroke="#10b981" 
                    strokeWidth={3} 
                    fillOpacity={1} 
                    fill="url(#colorBalance)" 
                    animationDuration={2000}
                />
                </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* 3. RECENT ACTIVITY LIST (STYLED) */}
        <div>
            <h3 className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-4 flex items-center gap-2">
                <History size={14}/> Recent Activity
            </h3>
            <motion.div 
                initial="hidden" animate="visible"
                variants={{ visible: { transition: { staggerChildren: 0.1 } } }}
                className="space-y-3"
            >
            {trades.slice(0, 4).map((trade, i) => (
                <motion.div 
                    key={trade._id}
                    variants={{ hidden: { y: 20, opacity: 0 }, visible: { y: 0, opacity: 1 } }}
                >
                    <TradeListItem trade={trade} onClick={() => setShowDetailModal(trade)} />
                </motion.div>
            ))}
            </motion.div>
        </div>
      </div>
    );
  };

  const TradeListItem = ({ trade, onClick }) => (
    <GlassCard onClick={onClick} className="flex justify-between items-center hover:bg-slate-800/50 transition-colors">
      <div className="flex items-center gap-4">
        <div className={`w-1.5 h-12 rounded-full ${trade.result === 'Win' ? 'bg-emerald-500' : trade.result === 'Loss' ? 'bg-rose-500' : 'bg-slate-500'}`}></div>
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-bold text-white text-lg">{trade.pair}</span>
            <Badge text={trade.type} />
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <span className="flex items-center gap-1"><Calendar size={10}/> {trade.date}</span>
            <span className="flex items-center gap-1"><Clock size={10}/> {trade.time}</span>
          </div>
        </div>
      </div>
      <div className="text-right">
        <div className={`font-mono font-bold text-xl ${trade.result === 'Win' ? 'text-emerald-400' : 'text-rose-400'}`}>
          {trade.result === 'Win' ? '+' : ''}{trade.pnl}
        </div>
        <Badge text={trade.result} />
      </div>
    </GlassCard>
  );

  return (
    <div className="min-h-screen bg-[#020617] text-slate-200 font-sans selection:bg-emerald-500/30">
      
      {/* HEADER */}
      <header className="fixed top-0 w-full z-20 bg-[#020617]/90 backdrop-blur-xl border-b border-white/5 px-6 py-4">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-gradient-to-br from-emerald-500 to-blue-600 rounded-xl flex items-center justify-center font-black text-black text-lg">FX</div>
            <span className="font-bold text-xl tracking-tight text-white">Trade<span className="text-emerald-400">Sync</span></span>
          </div>
          <button 
            onClick={() => setShowModal(true)}
            className="bg-emerald-500 hover:bg-emerald-400 text-black font-bold px-4 py-2 rounded-full shadow-[0_0_15px_rgba(16,185,129,0.4)] flex items-center gap-2 transition-all"
          >
            <Plus size={20} /> <span className="hidden sm:inline">New Entry</span>
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="pt-28 px-4 max-w-5xl mx-auto min-h-screen">
        {loading ? (
          <div className="flex justify-center pt-20"><div className="animate-spin w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full"></div></div>
        ) : (
          <>
            {activeTab === 'home' && renderDashboard()}
            
            {activeTab === 'history' && (
              <div className="pb-24 space-y-4">
                <h2 className="text-2xl font-bold text-white mb-6">Trade History</h2>
                {trades.map(trade => (
                  <TradeListItem key={trade._id} trade={trade} onClick={() => setShowDetailModal(trade)} />
                ))}
              </div>
            )}
            
            {/* Simple Read-only views for Rules/Setups */}
            {(activeTab === 'rules' || activeTab === 'setups') && (
               <div className="pb-24 grid grid-cols-1 md:grid-cols-2 gap-4">
                 {(activeTab === 'rules' ? rules : setups).map(item => (
                   <GlassCard key={item._id} className="flex items-center gap-3">
                     <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
                     <span className="font-medium text-lg">{item.title}</span>
                   </GlassCard>
                 ))}
               </div>
            )}
          </>
        )}
      </main>

      {/* --- NEW TRADE MODAL --- */}
      <AnimatePresence>
        {showModal && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center"
          >
            <motion.div 
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              className="bg-slate-900 w-full sm:max-w-2xl sm:rounded-2xl rounded-t-3xl border border-white/10 p-6 h-[90vh] sm:h-[85vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-6 sticky top-0 bg-slate-900 z-10 py-2">
                <h2 className="text-2xl font-bold text-white">Journal Entry</h2>
                <button onClick={() => setShowModal(false)} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700"><X size={20}/></button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                
                {/* 1. Pair, Date, Time, PnL */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-xs text-slate-400 uppercase font-bold ml-1">Pair</label>
                    <input type="text" placeholder="EURUSD" required className="input-field" 
                      value={formData.pair} onChange={e => setFormData({...formData, pair: e.target.value})} />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-xs text-slate-400 uppercase font-bold ml-1">PnL ($)</label>
                    <input type="number" placeholder="0.00" required className="input-field" 
                      value={formData.pnl} onChange={e => setFormData({...formData, pnl: e.target.value})} />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 uppercase font-bold ml-1">Date</label>
                    <input type="date" required className="input-field" 
                      value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 uppercase font-bold ml-1">Time</label>
                    <input type="time" required className="input-field" 
                      value={formData.time} onChange={e => setFormData({...formData, time: e.target.value})} />
                  </div>
                </div>

                {/* 2. Buy/Sell & Result */}
                <div className="flex gap-2">
                  {['Buy', 'Sell'].map(t => (
                    <button type="button" key={t} onClick={() => setFormData({...formData, type: t})}
                      className={`flex-1 py-3 rounded-xl font-bold border transition-all ${formData.type === t ? (t==='Buy'?'bg-blue-500/20 border-blue-500 text-blue-400':'bg-orange-500/20 border-orange-500 text-orange-400') : 'border-white/5 bg-slate-800 text-slate-400'}`}>
                      {t}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                   {['Win', 'Loss', 'BE'].map(r => (
                    <button type="button" key={r} onClick={() => setFormData({...formData, result: r})}
                      className={`flex-1 py-3 rounded-xl font-bold border transition-all ${formData.result === r ? (r==='Win'?'bg-emerald-500/20 border-emerald-500 text-emerald-400': r==='Loss' ? 'bg-rose-500/20 border-rose-500 text-rose-400' : 'bg-slate-500/20 border-slate-500 text-slate-300') : 'border-white/5 bg-slate-800 text-slate-400'}`}>
                      {r}
                    </button>
                  ))}
                </div>

                {/* 3. Setup & Confirmations */}
                <div>
                  <label className="text-xs text-slate-400 uppercase font-bold mb-2 block">Strategy Setup</label>
                  <select 
                    className="input-field w-full"
                    value={formData.setupUsed} onChange={e => setFormData({...formData, setupUsed: e.target.value})}
                  >
                    <option value="">Select Strategy...</option>
                    {setups.map(s => <option key={s._id} value={s._id}>{s.title}</option>)}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 uppercase font-bold mb-2 block">Entry Confirmations (Tick)</label>
                  <div className="flex flex-wrap gap-2">
                    {confirmations.map(c => (
                      <button type="button" key={c._id} onClick={() => handleCheckbox('confirmations', c._id)}
                        className={`px-3 py-1.5 rounded-lg text-sm border transition-all ${formData.confirmations.includes(c._id) ? 'bg-blue-500/20 border-blue-500 text-blue-400' : 'bg-slate-800 border-white/5 text-slate-400'}`}>
                        {c.title}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Rules Checklist */}
                <div>
                   <label className="text-xs text-slate-400 uppercase font-bold mb-2 block">Rules Followed (Checklist)</label>
                   <div className="space-y-2 max-h-40 overflow-y-auto pr-2 custom-scrollbar">
                     {rules.map(r => (
                       <div key={r._id} onClick={() => handleCheckbox('rulesFollowed', r._id)}
                         className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${formData.rulesFollowed.includes(r._id) ? 'bg-emerald-500/10 border-emerald-500' : 'bg-slate-800 border-white/5'}`}>
                         <div className={`w-5 h-5 rounded border flex items-center justify-center ${formData.rulesFollowed.includes(r._id) ? 'bg-emerald-500 border-emerald-500 text-black' : 'border-slate-600'}`}>
                           {formData.rulesFollowed.includes(r._id) && <CheckCircle size={14} />}
                         </div>
                         <span className="text-sm text-slate-300">{r.title}</span>
                       </div>
                     ))}
                   </div>
                </div>

                {/* 5. Image Uploads */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400 uppercase font-bold">Before Chart</label>
                    <div className="relative h-32 bg-slate-800 rounded-xl border-2 border-dashed border-slate-700 hover:border-slate-500 transition-colors flex flex-col items-center justify-center">
                       <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'beforeImage')} className="absolute inset-0 opacity-0 cursor-pointer" />
                       {formData.beforeImage ? <span className="text-emerald-400 text-xs text-center px-2">{formData.beforeImage.name}</span> : <><Upload size={24} className="text-slate-500 mb-2"/><span className="text-xs text-slate-500">Upload</span></>}
                    </div>
                  </div>
                   <div className="space-y-2">
                    <label className="text-xs text-slate-400 uppercase font-bold">After Chart</label>
                    <div className="relative h-32 bg-slate-800 rounded-xl border-2 border-dashed border-slate-700 hover:border-slate-500 transition-colors flex flex-col items-center justify-center">
                       <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'afterImage')} className="absolute inset-0 opacity-0 cursor-pointer" />
                       {formData.afterImage ? <span className="text-emerald-400 text-xs text-center px-2">{formData.afterImage.name}</span> : <><Upload size={24} className="text-slate-500 mb-2"/><span className="text-xs text-slate-500">Upload</span></>}
                    </div>
                  </div>
                </div>

                {/* 6. Notes */}
                <textarea placeholder="Trade Analysis / Notes..." required
                  className="input-field min-h-[100px]"
                  value={formData.reason} onChange={e => setFormData({...formData, reason: e.target.value})}
                ></textarea>

                <button type="submit" disabled={submitting} className="w-full bg-emerald-500 hover:bg-emerald-400 text-black font-black py-4 rounded-xl shadow-lg transition-all disabled:opacity-50">
                  {submitting ? 'Uploading & Saving...' : 'Journal Trade'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* --- DETAILS MODAL --- */}
      <AnimatePresence>
        {showDetailModal && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setShowDetailModal(null)}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div 
               initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
               onClick={e => e.stopPropagation()}
               className="bg-[#020617] w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10"
            >
              <div className="p-6 border-b border-white/10 flex justify-between items-start sticky top-0 bg-[#020617] z-10">
                 <div>
                    <h2 className="text-3xl font-black text-white">{showDetailModal.pair}</h2>
                    <div className="flex gap-3 mt-2 text-slate-400 text-sm">
                       <span className="flex items-center gap-1"><Calendar size={14}/> {showDetailModal.date}</span>
                       <span className="flex items-center gap-1"><Clock size={14}/> {showDetailModal.time}</span>
                    </div>
                 </div>
                 <div className="text-right">
                    <div className={`text-4xl font-mono font-black ${showDetailModal.result === 'Win' ? 'text-emerald-400' : 'text-rose-400'}`}>
                       {showDetailModal.pnl > 0 ? '+' : ''}{showDetailModal.pnl}
                    </div>
                    <Badge text={showDetailModal.result} />
                 </div>
              </div>

              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Left Side: Images */}
                <div className="space-y-6">
                   <div>
                      <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Before Entry</h4>
                      {showDetailModal.beforeImage ? (
                        <img src={urlFor(showDetailModal.beforeImage).url()} alt="Before" className="rounded-xl border border-white/10 w-full" />
                      ) : <div className="h-40 bg-slate-900 rounded-xl flex items-center justify-center text-slate-600">No Image</div>}
                   </div>
                   <div>
                      <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">After Result</h4>
                      {showDetailModal.afterImage ? (
                        <img src={urlFor(showDetailModal.afterImage).url()} alt="After" className="rounded-xl border border-white/10 w-full" />
                      ) : <div className="h-40 bg-slate-900 rounded-xl flex items-center justify-center text-slate-600">No Image</div>}
                   </div>
                </div>

                {/* Right Side: Data */}
                <div className="space-y-6">
                   <GlassCard className="bg-slate-900/40">
                      <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Strategy</h4>
                      <div className="text-xl font-bold text-white">{showDetailModal.setupUsed?.title || "N/A"}</div>
                   </GlassCard>

                   <div>
                      <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Confirmations</h4>
                      <div className="flex flex-wrap gap-2">
                         {showDetailModal.confirmations?.length > 0 ? showDetailModal.confirmations.map((c, i) => (
                           <span key={i} className="px-2 py-1 bg-blue-500/10 text-blue-300 border border-blue-500/20 rounded text-xs">{c.title}</span>
                         )) : <span className="text-slate-600 text-sm">None recorded</span>}
                      </div>
                   </div>

                   <div>
                      <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Rules Followed</h4>
                      <div className="space-y-1">
                         {showDetailModal.rulesFollowed?.length > 0 ? showDetailModal.rulesFollowed.map((r, i) => (
                           <div key={i} className="flex items-center gap-2 text-emerald-400 text-sm">
                              <CheckCircle size={14}/> {r.title}
                           </div>
                         )) : <span className="text-rose-400 text-sm">No rules followed!</span>}
                      </div>
                   </div>

                   <div className="pt-4 border-t border-white/10">
                      <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Notes</h4>
                      <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">{showDetailModal.reason}</p>
                   </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* BOTTOM NAV */}
      <nav className="fixed bottom-0 w-full bg-[#020617]/90 backdrop-blur-xl border-t border-white/5 pb-safe px-6 py-3 flex justify-between items-center z-40 max-w-5xl mx-auto left-0 right-0">
        {[
          { id: 'home', icon: Home, label: 'Dashboard' },
          { id: 'history', icon: History, label: 'Journal' },
          { id: 'rules', icon: BookOpen, label: 'Rules' },
          { id: 'setups', icon: Layers, label: 'Setups' },
        ].map(item => (
          <button key={item.id} onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center gap-1 transition-colors ${activeTab === item.id ? 'text-emerald-400' : 'text-slate-500'}`}>
            <item.icon size={22} strokeWidth={activeTab === item.id ? 2.5 : 2} />
            <span className="text-[10px] font-bold">{item.label}</span>
          </button>
        ))}
      </nav>
      
      {/* Global CSS for Inputs */}
      <style>{`
        .input-field {
          width: 100%;
          background-color: rgb(30 41 59 / 0.5);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 0.75rem;
          padding: 0.75rem 1rem;
          color: white;
          font-weight: 500;
          outline: none;
          transition: all 0.2s;
        }
        .input-field:focus {
          border-color: rgba(16, 185, 129, 0.5);
          background-color: rgb(30 41 59);
        }
        /* Hide scrollbar for clean look */
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
      `}</style>
    </div>
  );
}