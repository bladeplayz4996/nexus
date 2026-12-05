import { Router } from 'express';
import { pool } from '../../database/pool.js';
import { requireAuth } from './auth.js';
import { normalizeDashboardState } from './state_validation.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT last_guild_id,last_section,last_page,sidebar_collapsed,state,updated_at FROM dashboard_user_state WHERE user_id=$1',
      [req.session.user.id]
    );
    res.json(rows[0] || { last_guild_id:null,last_section:'general',last_page:'Main',sidebar_collapsed:false,state:{} });
  } catch (error) {
    console.error('[dashboard-state:get]', error);
    res.status(500).json({ error:'Could not restore dashboard state.' });
  }
});

router.put('/', async (req, res) => {
  let state;
  try { state = normalizeDashboardState(req.body); }
  catch (error) { return res.status(400).json({ error:error.message }); }
  try {
    const { rows } = await pool.query(
      `INSERT INTO dashboard_user_state(user_id,last_guild_id,last_section,last_page,sidebar_collapsed)
       VALUES($1,$2,$3,$4,$5)
       ON CONFLICT(user_id) DO UPDATE SET last_guild_id=EXCLUDED.last_guild_id,
       last_section=EXCLUDED.last_section,last_page=EXCLUDED.last_page,
       sidebar_collapsed=EXCLUDED.sidebar_collapsed,updated_at=now()
       RETURNING last_guild_id,last_section,last_page,sidebar_collapsed,updated_at`,
      [req.session.user.id,state.guildId,state.section,state.page,state.sidebarCollapsed]
    );
    res.json(rows[0]);
  } catch (error) {
    console.error('[dashboard-state:save]', error);
    res.status(500).json({error:'Could not save dashboard state.'});
  }
});

export default router;
