
import { GoogleGenAI, Type } from "@google/genai";
import { DonorPost, ReceiverRequest, Status } from "../types";

// Always use process.env.API_KEY for the API key
const ai = new GoogleGenAI({ 
  apiKey: process.env.API_KEY 
});

// --- FALLBACK LOGIC SYSTEMS ---

const getFallbackMatches = (donors: DonorPost[], receivers: ReceiverRequest[]) => {
  console.log("Using Heuristic Fallback for Matching...");
  const matches = [];
  const usedReceiverIds = new Set<string>();

  // Sort donors by spoilage risk (descending) to prioritize saving at-risk food
  const sortedDonors = [...donors].sort((a, b) => b.spoilageRisk - a.spoilageRisk);

  for (const donor of sortedDonors) {
    if (donor.status !== Status.PENDING) continue;

    // Find best available receiver (simple heuristic: first available matching need or any)
    const match = receivers.find(r => 
      r.status === Status.PENDING && 
      !usedReceiverIds.has(r.id) &&
      (r.needType === donor.foodType || Math.abs(r.peopleCount - donor.quantity) < 50)
    );

    if (match) {
      matches.push({
        donorId: donor.id,
        receiverId: match.id,
        matchScore: 0.85 + (Math.random() * 0.1), // Simulated high score
        reason: "Heuristic Match: High urgency/risk alignment (Offline Mode)"
      });
      usedReceiverIds.add(match.id);
    }
  }
  return matches;
};

const calculateFallbackRisk = (temperature: number, hoursSincePrep: number) => {
  // Simple formula: Base 0.1 + Temp Factor + Time Factor
  let risk = 0.1;
  if (temperature > 25) risk += (temperature - 25) * 0.03;
  risk += hoursSincePrep * 0.08;
  return Math.min(Math.max(risk, 0.05), 0.99); // Clamp between 0.05 and 0.99
};

// --- API FUNCTIONS ---

export const getAIPairedMatches = async (donors: DonorPost[], receivers: ReceiverRequest[]) => {
  const prompt = `
    Act as a logistics optimization engine for a food rescue platform. 
    Match the following available food donations to the most suitable receiver requests.
    
    Rules:
    1. Priority to high spoilage risk items.
    2. Priority to high urgency requests.
    3. Match quantities as best as possible.

    Donors: ${JSON.stringify(donors)}
    Receivers: ${JSON.stringify(receivers)}

    Return a JSON array of matches with the following schema:
    [{ "donorId": "string", "receiverId": "string", "matchScore": number, "reason": "string" }]
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              donorId: { type: Type.STRING },
              receiverId: { type: Type.STRING },
              matchScore: { type: Type.NUMBER },
              reason: { type: Type.STRING }
            },
            required: ["donorId", "receiverId", "matchScore"]
          }
        }
      }
    });

    return JSON.parse(response.text || "[]");
  } catch (error) {
    console.warn("AI Matching Service unavailable (Quota/Network). Switching to local heuristics.", error);
    return getFallbackMatches(donors, receivers);
  }
};

export const predictSpoilageRisk = async (foodType: string, temperature: number, humidity: number, hoursSincePrep: number) => {
  const prompt = `Predict spoilage risk (0.0 to 1.0) for ${foodType} given: ${temperature}°C, ${humidity}% humidity, and prepared ${hoursSincePrep} hours ago in an Indian climate. Return ONLY the number.`;
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    
    const risk = parseFloat(response.text?.trim() || "0.5");
    return isNaN(risk) ? calculateFallbackRisk(temperature, hoursSincePrep) : risk;
  } catch (error) {
    console.warn("AI Spoilage Prediction Service unavailable. Switching to local heuristics.", error);
    return calculateFallbackRisk(temperature, hoursSincePrep);
  }
};

export const generateImpactReport = async (donors: DonorPost[], receivers: ReceiverRequest[]) => {
  const totalFood = donors.reduce((acc, d) => acc + d.quantity, 0);
  const totalPeople = receivers.reduce((acc, r) => acc + r.peopleCount, 0);
  const co2Saved = (totalFood * 2.5).toFixed(1);
  const mealsServed = totalFood * 3;

  const prompt = `
    You are the Chief Impact Officer for 'Annapurna'. Generate a robust HTML status report (content only, no html/body tags) based on this live data:
    
    - Total Food Rescued: ${totalFood} KG
    - Potential Beneficiaries: ${totalPeople}
    - CO2 Emissions Avoided: ${co2Saved} KG
    - Meals Provided: ${mealsServed}
    
    Structure the HTML exactly as follows:
    1. A short, professional paragraph text about the operational cycle and food sovereignty.
    2. A Grid (grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4) of cards. Each card must look like this:
       <div class="bg-slate-50 p-6 rounded-2xl flex items-center gap-4">
          <div class="text-3xl text-indigo-500"><i class="fas fa-icon"></i></div>
          <div><div class="text-[10px] font-black uppercase text-slate-400">Label</div><div class="text-2xl font-black text-[#0f172a] text-[#E55A1D]">Value</div></div>
       </div>
    3. A Header "STRATEGIC RECOMMENDATIONS (NEXT 24 HOURS)"
    4. A list of 3 recommendations. Each recommendation must be a div with a colored left border (border-l-4), padding, and background slate-50.
       Example: <div class="bg-slate-50 p-4 rounded-r-xl border-l-4 border-indigo-500">...</div>
    
    Return ONLY the raw HTML string.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text;
  } catch (error) {
    return `
      <div class="space-y-8">
        <p class="text-slate-600 leading-relaxed font-medium">
            Today’s operational cycle marks a definitive stride toward food sovereignty and environmental stewardship. By successfully intercepting surplus nutrition and redirecting it to high-need urban clusters, Annapurna is not just delivering meals; we are neutralizing the carbon footprint of food waste.
        </p>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-slate-50 p-6 rounded-2xl flex items-center gap-4 border border-slate-100">
                <div class="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600 text-2xl"><i class="fas fa-truck-loading"></i></div>
                <div>
                    <div class="text-[10px] font-black uppercase text-slate-400 tracking-widest">Food Rescued</div>
                    <div class="text-3xl font-black text-[#E55A1D]">${totalFood} KG</div>
                </div>
            </div>
            <div class="bg-slate-50 p-6 rounded-2xl flex items-center gap-4 border border-slate-100">
                <div class="w-12 h-12 bg-sky-100 rounded-xl flex items-center justify-center text-sky-600 text-2xl"><i class="fas fa-users"></i></div>
                <div>
                    <div class="text-[10px] font-black uppercase text-slate-400 tracking-widest">Beneficiaries</div>
                    <div class="text-3xl font-black text-[#E55A1D]">${totalPeople}</div>
                </div>
            </div>
            <div class="bg-slate-50 p-6 rounded-2xl flex items-center gap-4 border border-slate-100">
                <div class="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center text-emerald-600 text-2xl"><i class="fas fa-leaf"></i></div>
                <div>
                    <div class="text-[10px] font-black uppercase text-slate-400 tracking-widest">CO2 Avoided</div>
                    <div class="text-3xl font-black text-[#E55A1D]">${co2Saved} KG</div>
                </div>
            </div>
            <div class="bg-slate-50 p-6 rounded-2xl flex items-center gap-4 border border-slate-100">
                <div class="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center text-amber-600 text-2xl"><i class="fas fa-bowl-rice"></i></div>
                <div>
                    <div class="text-[10px] font-black uppercase text-slate-400 tracking-widest">Meals Provided</div>
                    <div class="text-3xl font-black text-[#E55A1D]">${mealsServed}</div>
                </div>
            </div>
        </div>

        <div>
            <h4 class="text-xs font-black text-[#0f172a] uppercase tracking-widest mb-4">Strategic Recommendations (Next 24 Hours)</h4>
            <div class="space-y-4">
                <div class="bg-slate-50 p-5 rounded-r-2xl border-l-4 border-[#5d5fef] shadow-sm">
                    <h5 class="font-bold text-[#0f172a] text-sm mb-1 italic">Late-Night Surplus Capture</h5>
                    <p class="text-xs text-slate-500 font-medium">Mobilize rapid-response logistics to handle "Wedding Season" banquet surplus between 11:00 PM and 1:00 AM.</p>
                </div>
                <div class="bg-slate-50 p-5 rounded-r-2xl border-l-4 border-[#E55A1D] shadow-sm">
                    <h5 class="font-bold text-[#0f172a] text-sm mb-1 italic">Congestion Bypass Strategy</h5>
                    <p class="text-xs text-slate-500 font-medium">Schedule early-morning distribution to community 'Anganwadi' centers before 7:30 AM to avoid peak traffic.</p>
                </div>
                <div class="bg-slate-50 p-5 rounded-r-2xl border-l-4 border-[#5d5fef] shadow-sm">
                    <h5 class="font-bold text-[#0f172a] text-sm mb-1 italic">Kirana Network Integration</h5>
                    <p class="text-xs text-slate-500 font-medium">Partner with local neighborhood grocers to serve as temporary "micro-cold-hubs" for dairy-heavy items.</p>
                </div>
            </div>
        </div>
      </div>
    `;
  }
};
