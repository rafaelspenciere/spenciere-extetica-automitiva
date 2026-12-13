import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const projectId = 'spenciere-rules-tests';
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: await readFile('firestore.rules', 'utf8') }
  });

  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/customer-a'), {
      displayName: 'Cliente A', email: 'a@example.com', role: 'customer', createdAt: '2026-01-01'
    });
    await setDoc(doc(db, 'users/customer-b'), {
      displayName: 'Cliente B', email: 'b@example.com', role: 'customer', createdAt: '2026-01-01'
    });
    const vehicle = {
      ownerUid: 'customer-a', ownerName: 'Cliente A', ownerEmail: 'a@example.com',
      serviceName: 'Polimento', make: 'Honda', model: 'Civic', plate: 'ABC1D23',
      color: 'Preto', status: 'received', queueAhead: 0, currentStep: 'Veículo recebido',
      entryDate: '2026-01-01', notes: '', photos: [],
      createdAt: new Date(), updatedAt: new Date()
    };
    await setDoc(doc(db, 'vehicles/vehicle-a'), vehicle);
    await setDoc(doc(db, 'public_queue/current'), {
      waitingCount: 2, updatedAt: new Date(), publicMessage: ''
    });
    await setDoc(doc(db, 'private_records/secret'), { value: 'confidencial' });
  });
});

after(async () => {
  if (env) await env.cleanup();
});

test('cliente autenticado consegue consultar somente o próprio veículo', async () => {
  const ownDb = env.authenticatedContext('customer-a', { email: 'a@example.com' }).firestore();
  const otherDb = env.authenticatedContext('customer-b', { email: 'b@example.com' }).firestore();
  await assertSucceeds(getDoc(doc(ownDb, 'vehicles/vehicle-a')));
  await assertFails(getDoc(doc(otherDb, 'vehicles/vehicle-a')));
});

test('cliente não consegue listar dados de outro cliente', async () => {
  const db = env.authenticatedContext('customer-a', { email: 'a@example.com' }).firestore();
  await assertFails(getDoc(doc(db, 'users/customer-b')));
});

test('cliente não consegue criar veículo nem alterar status', async () => {
  const db = env.authenticatedContext('customer-a', { email: 'a@example.com' }).firestore();
  const ref = doc(db, 'vehicles/forged');
  await assertFails(setDoc(ref, { ownerUid: 'customer-a', status: 'ready' }));
  await assertFails(setDoc(doc(db, 'vehicles/vehicle-a'), { status: 'ready' }, { merge: true }));
});

test('cliente não consegue se promover a administrador', async () => {
  const db = env.authenticatedContext('customer-a', { email: 'a@example.com' }).firestore();
  await assertFails(setDoc(doc(db, 'users/customer-a'), {
    displayName: 'Cliente A', email: 'a@example.com', role: 'admin', createdAt: '2026-01-01'
  }));
});

test('fila pública revela somente o documento agregado autorizado', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(db, 'public_queue/current')));
  await assertFails(getDoc(doc(db, 'private_records/secret')));
  await assertFails(setDoc(doc(db, 'public_queue/current'), {
    waitingCount: 999, updatedAt: new Date(), publicMessage: ''
  }));
});

test('usuário não autenticado não acessa dados privados', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, 'users/customer-a')));
  await assertFails(getDoc(doc(db, 'vehicles/vehicle-a')));
});