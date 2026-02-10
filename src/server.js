import app from './app.js';
import { config } from './config.js';

app.listen(config.port, () => {
  console.log(`Learn with Jiji backend running on port ${config.port}`);
});
