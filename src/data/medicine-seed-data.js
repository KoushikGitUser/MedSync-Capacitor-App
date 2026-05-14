import { generateUUID } from '@/utils/uuid';
import { nowISO } from '@/utils/date';

const SAMPLE_MEDICINES = [
  { name: 'Dolo 650', generic_name: 'Paracetamol 650mg', manufacturer: 'Micro Labs', composition: 'Paracetamol 650mg', category: 'tablet', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 15 },
  { name: 'Crocin Advance', generic_name: 'Paracetamol 500mg', manufacturer: 'GSK', composition: 'Paracetamol 500mg', category: 'tablet', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 15 },
  { name: 'Azithral 500', generic_name: 'Azithromycin 500mg', manufacturer: 'Alembic', composition: 'Azithromycin 500mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 3 },
  { name: 'Amoxyclav 625', generic_name: 'Amoxicillin + Clavulanate', manufacturer: 'Cipla', composition: 'Amoxicillin 500mg + Clavulanic acid 125mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 6 },
  { name: 'Pan 40', generic_name: 'Pantoprazole 40mg', manufacturer: 'Alkem', composition: 'Pantoprazole 40mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 15 },
  { name: 'Pan D', generic_name: 'Pantoprazole + Domperidone', manufacturer: 'Alkem', composition: 'Pantoprazole 40mg + Domperidone 10mg', category: 'capsule', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 15 },
  { name: 'Shelcal 500', generic_name: 'Calcium + Vitamin D3', manufacturer: 'Torrent', composition: 'Calcium Carbonate 1250mg + Vitamin D3 250IU', category: 'tablet', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 15 },
  { name: 'Allegra 120', generic_name: 'Fexofenadine 120mg', manufacturer: 'Sanofi', composition: 'Fexofenadine 120mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Augmentin 625', generic_name: 'Amoxicillin + Clavulanate', manufacturer: 'GSK', composition: 'Amoxicillin 500mg + Clavulanic acid 125mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Combiflam', generic_name: 'Ibuprofen + Paracetamol', manufacturer: 'Sanofi', composition: 'Ibuprofen 400mg + Paracetamol 325mg', category: 'tablet', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 20 },
  { name: 'Cetirizine 10mg', generic_name: 'Cetirizine', manufacturer: 'Mankind', composition: 'Cetirizine Hydrochloride 10mg', category: 'tablet', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Metformin 500', generic_name: 'Metformin 500mg', manufacturer: 'USV', composition: 'Metformin Hydrochloride 500mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Atorvastatin 10', generic_name: 'Atorvastatin 10mg', manufacturer: 'Zydus', composition: 'Atorvastatin Calcium 10mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Amlodipine 5', generic_name: 'Amlodipine 5mg', manufacturer: 'Cipla', composition: 'Amlodipine Besylate 5mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Ecosprin 75', generic_name: 'Aspirin 75mg', manufacturer: 'USV', composition: 'Aspirin 75mg (Enteric coated)', category: 'tablet', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 14 },
  { name: 'Telmisartan 40', generic_name: 'Telmisartan 40mg', manufacturer: 'Glenmark', composition: 'Telmisartan 40mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Rabeprazole 20', generic_name: 'Rabeprazole 20mg', manufacturer: 'Dr. Reddys', composition: 'Rabeprazole Sodium 20mg', category: 'capsule', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Montelukast 10', generic_name: 'Montelukast 10mg', manufacturer: 'Sun Pharma', composition: 'Montelukast Sodium 10mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Calpol 250 Syrup', generic_name: 'Paracetamol 250mg/5ml', manufacturer: 'GSK', composition: 'Paracetamol 250mg per 5ml', category: 'syrup', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'bottle', pack_size: 1 },
  { name: 'Benadryl Cough Syrup', generic_name: 'Diphenhydramine', manufacturer: 'J&J', composition: 'Diphenhydramine HCl + Ammonium Chloride + Sodium Citrate', category: 'syrup', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'bottle', pack_size: 1 },
  { name: 'Grilinctus Syrup', generic_name: 'Dextromethorphan + CPM', manufacturer: 'Franco-Indian', composition: 'Dextromethorphan 10mg + CPM 2mg per 5ml', category: 'syrup', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'bottle', pack_size: 1 },
  { name: 'Betadine Ointment', generic_name: 'Povidone-Iodine 5%', manufacturer: 'Win-Medicare', composition: 'Povidone-Iodine 5% w/w', category: 'ointment', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'tube', pack_size: 1 },
  { name: 'Soframycin Cream', generic_name: 'Framycetin 1%', manufacturer: 'Sanofi', composition: 'Framycetin Sulphate 1% w/w', category: 'cream', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'tube', pack_size: 1 },
  { name: 'Candid Cream', generic_name: 'Clotrimazole 1%', manufacturer: 'Glenmark', composition: 'Clotrimazole 1% w/w', category: 'cream', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'tube', pack_size: 1 },
  { name: 'Nasivion Nasal Drops', generic_name: 'Oxymetazoline 0.05%', manufacturer: 'Merck', composition: 'Oxymetazoline HCl 0.05%', category: 'drops', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'bottle', pack_size: 1 },
  { name: 'Ciprofloxacin Eye Drops', generic_name: 'Ciprofloxacin 0.3%', manufacturer: 'FDC', composition: 'Ciprofloxacin 0.3% w/v', category: 'drops', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'bottle', pack_size: 1 },
  { name: 'Monocef 1g Injection', generic_name: 'Ceftriaxone 1g', manufacturer: 'Aristo', composition: 'Ceftriaxone Sodium 1g', category: 'injection', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'vial', pack_size: 1 },
  { name: 'Voveran 75 Injection', generic_name: 'Diclofenac 75mg', manufacturer: 'Novartis', composition: 'Diclofenac Sodium 75mg/3ml', category: 'injection', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'ampoule', pack_size: 1 },
  { name: 'Asthalin Inhaler', generic_name: 'Salbutamol 100mcg', manufacturer: 'Cipla', composition: 'Salbutamol 100mcg per actuation', category: 'inhaler', gst_percent: 5, schedule_type: 'H', hsn_code: '3004', unit: 'piece', pack_size: 1 },
  { name: 'Budecort 200 Inhaler', generic_name: 'Budesonide 200mcg', manufacturer: 'Cipla', composition: 'Budesonide 200mcg per actuation', category: 'inhaler', gst_percent: 5, schedule_type: 'H', hsn_code: '3004', unit: 'piece', pack_size: 1 },
  { name: 'ORS Powder', generic_name: 'Oral Rehydration Salts', manufacturer: 'FDC', composition: 'Sodium Chloride + Potassium Chloride + Sodium Citrate + Dextrose', category: 'powder', gst_percent: 5, schedule_type: 'NONE', hsn_code: '3004', unit: 'sachet', pack_size: 1 },
  { name: 'Omez 20', generic_name: 'Omeprazole 20mg', manufacturer: 'Dr. Reddys', composition: 'Omeprazole 20mg', category: 'capsule', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Clavam 625', generic_name: 'Amoxicillin + Clavulanate', manufacturer: 'Alkem', composition: 'Amoxicillin 500mg + Clavulanic acid 125mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 6 },
  { name: 'Norflox TZ', generic_name: 'Norfloxacin + Tinidazole', manufacturer: 'Cipla', composition: 'Norfloxacin 400mg + Tinidazole 600mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Deriphyllin Retard 150', generic_name: 'Theophylline + Etofylline', manufacturer: 'Franco-Indian', composition: 'Theophylline 100mg + Etofylline 200mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Becosules Capsule', generic_name: 'B-Complex + Vitamin C', manufacturer: 'Pfizer', composition: 'Vitamin B-Complex with Vitamin C', category: 'capsule', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 20 },
  { name: 'Zincovit Tablet', generic_name: 'Multivitamin + Zinc', manufacturer: 'Apex', composition: 'Vitamins A, B, C, D, E + Zinc + Minerals', category: 'tablet', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 15 },
  { name: 'Liv 52 Tablet', generic_name: 'Herbal Hepatoprotective', manufacturer: 'Himalaya', composition: 'Capparis spinosa + Cichorium intybus + Mandur bhasma', category: 'ayurvedic', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Volini Spray', generic_name: 'Diclofenac Spray', manufacturer: 'Sun Pharma', composition: 'Diclofenac Diethylamine 1.16% w/w', category: 'other', gst_percent: 18, schedule_type: 'NONE', hsn_code: '3004', unit: 'bottle', pack_size: 1 },
  { name: 'Band-Aid Strips', generic_name: 'Adhesive Bandage', manufacturer: 'J&J', composition: 'Adhesive bandage strip', category: 'surgical', gst_percent: 18, schedule_type: 'NONE', hsn_code: '3005', unit: 'box', pack_size: 1 },
  { name: 'Alprazolam 0.25', generic_name: 'Alprazolam 0.25mg', manufacturer: 'Torrent', composition: 'Alprazolam 0.25mg', category: 'tablet', gst_percent: 12, schedule_type: 'X', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Tramadol 50', generic_name: 'Tramadol 50mg', manufacturer: 'Intas', composition: 'Tramadol Hydrochloride 50mg', category: 'capsule', gst_percent: 12, schedule_type: 'H1', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Codeine Phosphate 15', generic_name: 'Codeine 15mg', manufacturer: 'Piramal', composition: 'Codeine Phosphate 15mg', category: 'tablet', gst_percent: 12, schedule_type: 'H1', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Diazepam 5', generic_name: 'Diazepam 5mg', manufacturer: 'Ranbaxy', composition: 'Diazepam 5mg', category: 'tablet', gst_percent: 12, schedule_type: 'X', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Losartan 50', generic_name: 'Losartan 50mg', manufacturer: 'Torrent', composition: 'Losartan Potassium 50mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Glimepiride 1', generic_name: 'Glimepiride 1mg', manufacturer: 'USV', composition: 'Glimepiride 1mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Levothyroxine 50', generic_name: 'Levothyroxine 50mcg', manufacturer: 'Abbott', composition: 'Levothyroxine Sodium 50mcg', category: 'tablet', gst_percent: 5, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 100 },
  { name: 'Ranitidine 150', generic_name: 'Ranitidine 150mg', manufacturer: 'JB Chemicals', composition: 'Ranitidine HCl 150mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'Domperidone 10', generic_name: 'Domperidone 10mg', manufacturer: 'Torrent', composition: 'Domperidone 10mg', category: 'tablet', gst_percent: 12, schedule_type: 'H', hsn_code: '3004', unit: 'strip', pack_size: 10 },
  { name: 'B Complex Forte', generic_name: 'Vitamin B-Complex', manufacturer: 'Abbott', composition: 'Thiamine + Riboflavin + Niacinamide + Pyridoxine + Cyanocobalamin', category: 'tablet', gst_percent: 12, schedule_type: 'NONE', hsn_code: '3004', unit: 'strip', pack_size: 20 },
  { name: 'Vicks VapoRub', generic_name: 'Camphor + Menthol + Eucalyptus', manufacturer: 'P&G', composition: 'Camphor 5.2% + Menthol 2.8% + Eucalyptus oil 1.2%', category: 'otc', gst_percent: 18, schedule_type: 'NONE', hsn_code: '3004', unit: 'box', pack_size: 1 },
];

const BASE_PRICES = [
  { mrp: 3500, purchase: 2450, selling: 3500 },
  { mrp: 2500, purchase: 1750, selling: 2500 },
  { mrp: 8500, purchase: 5950, selling: 8500 },
  { mrp: 15000, purchase: 10500, selling: 15000 },
  { mrp: 6500, purchase: 4550, selling: 6500 },
  { mrp: 12000, purchase: 8400, selling: 12000 },
  { mrp: 18500, purchase: 12950, selling: 18500 },
  { mrp: 4500, purchase: 3150, selling: 4500 },
  { mrp: 5000, purchase: 3500, selling: 5000 },
  { mrp: 7000, purchase: 4900, selling: 7000 },
];

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function futureDate(daysFromNow) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().split('T')[0];
}

function pastDate(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().split('T')[0];
}

// Indices of medicines that should have low total stock (total ≤ 10 across all batches)
const LOW_STOCK_INDICES = new Set([2, 9, 16, 23, 38]);

function generateBatches(medicineId, index) {
  const batches = [];
  const batchCount = (index % 3) + 2; // 2-4 batches per medicine
  const priceSet = BASE_PRICES[index % BASE_PRICES.length];
  const forceLowStock = LOW_STOCK_INDICES.has(index);

  for (let i = 0; i < batchCount; i++) {
    const now = nowISO();
    let expiry;
    let stockQty;

    if (forceLowStock) {
      // Guaranteed low stock: each batch has 1-3 units so total stays ≤ 10
      expiry = futureDate(randomInt(120, 360));
      stockQty = randomInt(1, 3);
    } else if (i === 0 && index % 8 === 0) {
      // Some expired batches
      expiry = pastDate(randomInt(10, 60));
      stockQty = randomInt(0, 5);
    } else if (i === 0 && index % 5 === 0) {
      // Some expiring soon (<30 days)
      expiry = futureDate(randomInt(5, 28));
      stockQty = randomInt(2, 15);
    } else if (i === 1 && index % 4 === 0) {
      // Some expiring in 30-90 days
      expiry = futureDate(randomInt(31, 89));
      stockQty = randomInt(5, 30);
    } else {
      // Normal expiry (>90 days)
      expiry = futureDate(randomInt(120, 720));
      stockQty = randomInt(10, 100);
    }

    const variation = randomInt(-200, 200);
    const mrp = priceSet.mrp + variation;
    const purchaseRate = Math.round(mrp * 0.7);
    const sellingRate = mrp;

    batches.push({
      id: generateUUID(),
      medicine_id: medicineId,
      batch_no: `BN-${2025 + Math.floor(i / 2)}-${String(index * 10 + i + 1).padStart(3, '0')}`,
      mfg_date: pastDate(randomInt(60, 365)),
      expiry_date: expiry,
      mrp,
      purchase_rate: purchaseRate,
      selling_rate: sellingRate,
      stock_qty: stockQty,
      initial_qty: stockQty + randomInt(0, 50),
      is_active: 1,
      is_deleted: 0,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    });
  }

  return batches;
}

export function generateSeedData() {
  const now = nowISO();
  const medicines = [];
  const allBatches = [];

  SAMPLE_MEDICINES.forEach((med, index) => {
    const id = generateUUID();
    medicines.push({
      id,
      name: med.name,
      generic_name: med.generic_name,
      manufacturer: med.manufacturer,
      composition: med.composition,
      hsn_code: med.hsn_code,
      gst_percent: med.gst_percent,
      schedule_type: med.schedule_type,
      category: med.category,
      unit: med.unit,
      pack_size: med.pack_size,
      is_active: 1,
      is_deleted: 0,
      is_from_master_db: 1,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    });

    const batches = generateBatches(id, index);
    allBatches.push(...batches);
  });

  return { medicines, batches: allBatches };
}
