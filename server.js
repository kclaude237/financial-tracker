const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const Parser = require('rss-parser');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const parser = new Parser({
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
});

// CYBERSECURITY PASSWORD PROTECTION
const USERNAME = 'admin';
const PASSWORD = 'MySecretKey2024!'; 

app.use((req, res, next) => {
    const b64auth = (req.headers.authorization || '').split(' ')[1] || '';
    const [login, password] = Buffer.from(b64auth, 'base64').toString().split(':');
    if (login && password && login === USERNAME && password === PASSWORD) {
        return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="Secure Financial Tracker"');
    res.status(401).send('Authentication required.');
});

app.use(express.static(path.join(__dirname, 'public')));

const financialFeeds = {
    'Global Markets': ['https://finance.yahoo.com/news/rssindex'],
    'Stocks': ['https://feeds.marketwatch.com/marketwatch/topstories/'],
    'Crypto': ['https://cointelegraph.com/rss'],
    'Economy': ['https://feeds.bbci.co.uk/news/business/rss.xml'],
    'Tech Business': ['https://feeds.feedburner.com/Techcrunch/']
};

let seenUrls = new Set(); 
let latestArticles = []; 

async function fetchFinancialNews() {
    for (const [category, urls] of Object.entries(financialFeeds)) {
        for (const url of urls) {
            try {
                const feed = await parser.parseURL(url);
                feed.items.forEach(item => {
                    if (!seenUrls.has(item.link)) {
                        seenUrls.add(item.link);
                        latestArticles.unshift({
                            category: category, title: item.title, link: item.link,
                            pubDate: item.pubDate, snippet: item.contentSnippet || item.content || ''
                        });
                        io.emit('new_article', { category, title: item.title, link: item.link, pubDate: item.pubDate, snippet: item.contentSnippet || item.content || '' });
                    }
                });
            } catch (error) { console.error(`Error fetching ${category}:`, error.message); }
        }
    }
    if (latestArticles.length > 500) latestArticles = latestArticles.slice(0, 500);
    if (seenUrls.size > 10000) {
        const arr = Array.from(seenUrls);
        seenUrls = new Set(arr.slice(arr.length - 5000));
    }
}

io.on('connection', (socket) => {
    const articlesByCategory = {};
    const sortedMemory = [...latestArticles].sort((a, b) => {
        const dateA = new Date(a.pubDate).getTime();
        const dateB = new Date(b.pubDate).getTime();
        return (isNaN(dateB) ? Date.now() : dateB) - (isNaN(dateA) ? Date.now() : dateA);
    });
    for (const article of sortedMemory) {
        if (!articlesByCategory[article.category]) articlesByCategory[article.category] = [];
        articlesByCategory[article.category].push(article);
    }
    for (const category in articlesByCategory) {
        articlesByCategory[category].slice(0, 20).reverse().forEach(article => socket.emit('new_article', article));
    }
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
    console.log(`💹 Financial Tracker running! Open http://localhost:${PORT}`);
    console.log(`🔒 Protected by Username: ${USERNAME} | Password: ${PASSWORD}`);
    fetchFinancialNews(); 
    setInterval(fetchFinancialNews, 120000); 
});
