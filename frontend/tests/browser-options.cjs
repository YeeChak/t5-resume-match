// Keep the Windows acceptance default and support an explicit CI browser.
const executablePath = process.env.T5_BROWSER_EXECUTABLE;
module.exports = executablePath ? { executablePath, headless: true } : { channel: 'msedge', headless: true };
