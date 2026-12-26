// Reading one barcode, wherever the scanner is drawn: the food sheet's full scanner and Quick log's
// in-card one share this, so both answer a code the same way (own foods first, then the databases).
import { useRef, useState } from 'react';
import { haptic } from '../../lib/haptics';
import { isBarcode, lookupBarcode, ownFoodForBarcode } from '../../lib/foodSearch';
import { useFoodSetup } from '../../lib/AppDataContext';
import type { BarcodeType } from 'expo-camera';
import type { Food } from '../../lib/foods';

export const BARCODE_TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39'];

export function useBarcodeLookup({ onFound, resume = '', resumeError = '' }: { onFound: (food: Food) => void; resume?: string; resumeError?: string }) {
  // Their own foods first: a barcode they added from the label (or scanned before) is found offline.
  const { nutritionCustomFoods } = useFoodSetup();
  // Back from the label form (resume): the same code, its "not found" line, and the camera ignores it.
  const [code, setCode] = useState(resume);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(resume ? resumeError || `${resume} isn't in the food databases yet.` : '');
  // The last code wasn't in the database: offer the name search right under it.
  const [notFound, setNotFound] = useState(!!resume);
  // onBarcodeScanned fires on every frame; one read at a time.
  const lock = useRef(false);
  // A code the database didn't have: the camera ignores it while it stays in view, instead of
  // buzzing and erroring again every 1.2 s (C3 #34). A different code, or typing, still works.
  const missed = useRef(resume);

  const look = async (raw: string, fromCamera = false) => {
    const digits = raw.replace(/\D/g, '');
    if (!isBarcode(digits)) {
      setError('Barcodes are 8 to 14 digits. That one looks off.');
      setNotFound(false); // "Add it from the label" belongs to a real miss, not a mistyped number
      setTimeout(() => (lock.current = false), 1200);
      return;
    }
    setBusy(true);
    setError('');
    setNotFound(false);
    const own = ownFoodForBarcode(nutritionCustomFoods, digits);
    if (own) {
      if (fromCamera) haptic('success');
      setBusy(false);
      setTimeout(() => (lock.current = false), 1200);
      onFound(own);
      return;
    }
    try {
      const { food, down } = await lookupBarcode(digits);
      if (food) {
        if (fromCamera) haptic('success'); // the buzz means "found", not just "read"
        onFound(food);
      } else {
        missed.current = digits;
        setError(
          down
            ? `${digits} wasn't found, but one food database isn't answering. Try again in a minute, or add it from the label.`
            : `${digits} isn't in the food databases yet.`,
        );
        setNotFound(true);
      }
    } catch {
      setError("Couldn't reach the food database. Check your connection.");
    } finally {
      setBusy(false);
      setTimeout(() => (lock.current = false), 1200);
    }
  };
  /** The camera read something: one lookup at a time, and never the code it just missed. */
  const onScanned = (data: string) => {
    if (lock.current || data.replace(/\D/g, '') === missed.current) return;
    lock.current = true;
    setCode(data);
    void look(data, true);
  };
  const type = (v: string) => {
    setCode(v);
    setError('');
    setNotFound(false);
  };
  return { code, type, busy, error, notFound, missed, look, onScanned };
}
