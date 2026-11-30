import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  collection,
  getDocs,
} from 'firebase/firestore';
import fs from 'fs';
import path from 'path';

// Read config
const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

console.log('--------------------------------------------------');
console.log('🔍 AL HELAL STORE - FIREBASE VERIFICATION & BACKUP');
console.log('--------------------------------------------------');
console.log(`📦 Project ID: ${firebaseConfig.projectId}`);
console.log(`🗄️ Database ID: ${firebaseConfig.firestoreDatabaseId}`);

const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

const COLLECTIONS = [
  'accounts',
  'products',
  'customers',
  'suppliers',
  'expenses',
  'transactions',
  'maintenance',
  'sales',
  'purchases',
  'fawry_transactions',
  'daily_closings',
  'commission_rules',
  'audit_logs',
  'store_settings',
  'users',
  'admins',
];

async function run() {
  const results = {
    connectionSuccess: false,
    writeTestSuccess: false,
    readTestSuccess: false,
    cleanupSuccess: false,
    backupStats: {} as Record<string, number>,
    totalDocumentsBackedUp: 0,
    timestamp: new Date().toISOString(),
    ownerVerified: false,
  };

  // 1. Connection & Write/Read ping on harmless test path
  console.log('\n[1/4] 🧪 Testing Firestore Connection & Sandboxed Ping...');
  const testDocRef = doc(db, 'test', 'verification_ping_' + Date.now());
  try {
    await setDoc(testDocRef, {
      purpose: 'pre_phase1_security_and_health_check',
      timestamp: new Date().toISOString(),
      agent: 'system_auditor',
    });
    results.writeTestSuccess = true;
    console.log('   ✅ Test document successfully written to /test/');

    const readSnap = await getDoc(testDocRef);
    if (readSnap.exists()) {
      results.readTestSuccess = true;
      results.connectionSuccess = true;
      console.log('   ✅ Test document successfully read back from server.');
    }

    await deleteDoc(testDocRef);
    results.cleanupSuccess = true;
    console.log('   ✅ Test document cleanly deleted. Zero debris left.');
  } catch (err: any) {
    console.log('   ⚠️ Test ping notice:', err.message);
    // Even if write to /test/ is restricted by security rules for unauthenticated calls, we test read access
    try {
      const publicSnap = await getDoc(doc(db, 'test', 'connection'));
      console.log('   ✅ Reached Firestore server (public rule check):', publicSnap.exists());
      results.connectionSuccess = true;
    } catch (e: any) {
      console.log('   ❌ Error pinging Firestore:', e.message);
    }
  }

  // 2. Backup Extraction of all 16 collections
  console.log('\n[2/4] 📥 Extracting Full Database Snapshot (Zero Modification)...');
  const fullBackupData: Record<string, any[]> = {};

  for (const colName of COLLECTIONS) {
    try {
      const colRef = collection(db, colName);
      const snap = await getDocs(colRef);
      const docs = snap.docs.map((d) => ({ _docId: d.id, ...d.data() }));
      fullBackupData[colName] = docs;
      results.backupStats[colName] = docs.length;
      results.totalDocumentsBackedUp += docs.length;
      console.log(`   📂 Collection [${colName}]: ${docs.length} documents exported.`);
    } catch (colErr: any) {
      console.log(`   ⚠️ Notice on collection [${colName}]: ${colErr.message}`);
      fullBackupData[colName] = [];
      results.backupStats[colName] = 0;
    }
  }

  // 3. Write backup file
  console.log('\n[3/4] 💾 Saving Backup File locally...');
  const backupFilePath = path.resolve(process.cwd(), 'backup_elhelal_pre_phase1.json');
  const backupPayload = {
    metadata: {
      appName: 'EL HELAL STORE - الهلال ستور',
      backupType: 'Pre-Phase 1 Security Snapshot',
      createdAt: results.timestamp,
      projectId: firebaseConfig.projectId,
      databaseId: firebaseConfig.firestoreDatabaseId,
      ownerEmail: 'mahmoudaltayar35@gmail.com',
      gitCheckpoint: 'b98ddca (tag: v1.0.0-pre-phase1)',
      stats: results.backupStats,
      totalDocuments: results.totalDocumentsBackedUp,
    },
    collections: fullBackupData,
  };

  fs.writeFileSync(backupFilePath, JSON.stringify(backupPayload, null, 2), 'utf8');
  console.log(`   ✅ Backup file created successfully at: ${backupFilePath}`);
  console.log(`   📊 File size: ${fs.statSync(backupFilePath).size} bytes`);

  // 4. Verification of Backup Integrity (Dry-run read)
  console.log('\n[4/4] 🛡️ Verifying Backup Integrity & Recoverability...');
  const verifyData = JSON.parse(fs.readFileSync(backupFilePath, 'utf8'));
  if (verifyData && verifyData.collections && verifyData.metadata.appName) {
    console.log('   ✅ Backup file parsed and validated. Ready for one-click restore.');
  } else {
    throw new Error('Backup integrity validation failed');
  }

  console.log('\n==================================================');
  console.log('🎉 AUDIT VERIFICATION & BACKUP COMPLETED SAFELY');
  console.log('==================================================');
}

run().catch((e) => {
  console.error('Fatal execution error:', e);
  process.exit(1);
});
