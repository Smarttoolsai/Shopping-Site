import React, { useState } from 'react';
import { Ruler, X } from 'lucide-react';

interface SizeChartModalProps {
  categorySlug: string;
  lang: 'en' | 'bn';
  onClose: () => void;
}

const CLOTHING_ROWS = [
  { size: 'S', chestIn: '36–38', lengthIn: '26', chestCm: '91–97', lengthCm: '66' },
  { size: 'M', chestIn: '38–40', lengthIn: '27', chestCm: '97–102', lengthCm: '69' },
  { size: 'L', chestIn: '40–42', lengthIn: '28', chestCm: '102–107', lengthCm: '71' },
  { size: 'XL', chestIn: '42–44', lengthIn: '29', chestCm: '107–112', lengthCm: '74' },
  { size: 'XXL', chestIn: '44–46', lengthIn: '30', chestCm: '112–117', lengthCm: '76' },
];

const FOOTWEAR_ROWS = [
  { eu: '39', uk: '6', cm: '24.5', inVal: '9.6' },
  { eu: '40', uk: '6.5', cm: '25.0', inVal: '9.8' },
  { eu: '41', uk: '7.5', cm: '25.8', inVal: '10.2' },
  { eu: '42', uk: '8', cm: '26.5', inVal: '10.4' },
  { eu: '43', uk: '9', cm: '27.2', inVal: '10.7' },
  { eu: '44', uk: '9.5', cm: '28.0', inVal: '11.0' },
];

export function supportsSizeChart(categorySlug: string): boolean {
  const s = (categorySlug || '').toLowerCase();
  return (
    s.includes('fashion') ||
    s.includes('winter') ||
    s.includes('clothing') ||
    s.includes('shirt') ||
    s.includes('panjabi') ||
    s.includes('kids') ||
    s.includes('footwear') ||
    s.includes('shoe') ||
    s.includes('modest') ||
    s.includes('saree') ||
    s.includes('borka') ||
    s.includes('combo')
  );
}

export const SizeChartModal: React.FC<SizeChartModalProps> = ({ categorySlug, lang, onClose }) => {
  const isBn = lang === 'bn';
  const [unit, setUnit] = useState<'in' | 'cm'>('in');
  const isFootwear = categorySlug.toLowerCase().includes('shoe') || categorySlug.toLowerCase().includes('footwear');

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden text-[#0F172A]">
        <div className="flex items-center justify-between px-5 py-4 bg-[#131921] text-white">
          <div className="flex items-center gap-2">
            <Ruler className="w-4 h-4 text-[#FF9900]" />
            <h3 className="text-sm font-bold">{isBn ? 'সাইজ গাইড' : 'Size Chart'}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded-lg hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#64748B]">
              {isFootwear
                ? isBn ? 'পায়ের মাপ অনুযায়ী সঠিক সাইজ নির্বাচন করুন।' : 'Choose the closest size matching your foot length.'
                : isBn ? 'সাধারণ বাংলাদেশি স্ট্যান্ডার্ড মাপ (সামান্য পার্থক্য হতে পারে)।' : 'Standard BD fit reference (slight tolerance may apply).'}
            </p>
            <div className="inline-flex rounded-lg border border-[#CBD5E1] overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => setUnit('in')}
                className={`px-2.5 py-1 text-[11px] font-bold ${unit === 'in' ? 'bg-[#0B5FD7] text-white' : 'bg-white text-[#475569]'}`}
              >
                IN
              </button>
              <button
                type="button"
                onClick={() => setUnit('cm')}
                className={`px-2.5 py-1 text-[11px] font-bold ${unit === 'cm' ? 'bg-[#0B5FD7] text-white' : 'bg-white text-[#475569]'}`}
              >
                CM
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
            {isFootwear ? (
              <table className="w-full text-xs">
                <thead className="bg-[#F8FAFC] text-[#475569]">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-bold">EU</th>
                    <th className="py-2.5 px-3 text-left font-bold">UK</th>
                    <th className="py-2.5 px-3 text-left font-bold">
                      {isBn ? 'দৈর্ঘ্য' : 'Foot Length'} ({unit.toUpperCase()})
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {FOOTWEAR_ROWS.map((r) => (
                    <tr key={r.eu}>
                      <td className="py-2 px-3 font-bold">{r.eu}</td>
                      <td className="py-2 px-3">{r.uk}</td>
                      <td className="py-2 px-3">{unit === 'cm' ? r.cm : r.inVal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-[#F8FAFC] text-[#475569]">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-bold">{isBn ? 'সাইজ' : 'Size'}</th>
                    <th className="py-2.5 px-3 text-left font-bold">
                      {isBn ? 'বুক' : 'Chest'} ({unit.toUpperCase()})
                    </th>
                    <th className="py-2.5 px-3 text-left font-bold">
                      {isBn ? 'দৈর্ঘ্য' : 'Length'} ({unit.toUpperCase()})
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {CLOTHING_ROWS.map((r) => (
                    <tr key={r.size}>
                      <td className="py-2 px-3 font-bold">{r.size}</td>
                      <td className="py-2 px-3">{unit === 'in' ? r.chestIn : r.chestCm}</td>
                      <td className="py-2 px-3">{unit === 'in' ? r.lengthIn : r.lengthCm}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
