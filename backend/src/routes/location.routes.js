import express from 'express';
import { verifyAuth } from '../middleware/auth.js';
import { searchPlaces } from '../services/location.service.js';

const router = express.Router();

router.get('/search', verifyAuth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      return res.status(200).json({
        success: true,
        data: { places: [] }
      });
    }

    const places = await searchPlaces(q);

    return res.status(200).json({
      success: true,
      data: { places }
    });
  } catch (err) {
    console.error('[GET /locations/search] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'LOCATION_SEARCH_FAILED', message: 'Failed to search locations.' }
    });
  }
});

export default router;
