import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import { Server } from 'socket.io';
import cors from 'cors';
import { isToxic } from './utils/toxicity_check.js'; 
import { db , realtimeDB} from './config/firebase-config.js';
import { collection, addDoc, query, orderBy, limit, getDocs, serverTimestamp } from 'firebase/firestore';
import { ref, get } from 'firebase/database';
import { Ollama } from 'ollama';

// App setup
const PORT = process.env.PORT;
const app = express();
const server = app.listen(PORT, function(){
    console.log(`listening for requests on http://localhost:${PORT}`);
});
app.use(cors());
app.use(express.static('public')); // access frontend

// Set up Ollama
const modelName = "minimax-m2.7:cloud";

const ollama = new Ollama({ host: 'http://localhost:11434' });

// Summarize Helper : fetch last N messages from Firestore for context
async function getRecentMessages(n = 10){
    const q = query(
        collection(db, 'messages'),
        orderBy('timestamp', 'desc'),
        limit(n)
    );
    const snap = await getDocs(q);
    const msgs = [];
    snap.forEach(doc => msgs.push(doc.data()));
    return msgs.reverse(); 
}
// Socket setup & pass server
const io = new Server(server, {});

io.on('connection', async (socket) => {
    console.log('made socket connection', socket.id);

    // Fetch the last 10 messages when first reconnected
    try {
        const recentMsgs = await getRecentMessages(10)
        recentMsgs.forEach(msg => socket.emit('chat', msg)); // for loop to display recent msg

    } catch(error){
        console.error('Error fetching most recent messages: ', error)
    }

    // Receive input chat message -> Check and emit back message 
    socket.on('chat', async function(data){
        const userMessage = data.message.trim();

        // CHECK /summarize command
        if (userMessage.toLowerCase() === '/summarize') {
            try {
                io.sockets.emit('typing', `${modelName}`); // show typing indicator
                const recentMsgs = await getRecentMessages(10);
                const formatted = recentMsgs
                    .map(m => `${m.handle}: ${m.message}`)
                    .join('\n');
                
                const response = await ollama.chat({
                    model: modelName,
                    messages: [{
                        role: 'user',
                        content: `Summarize this chat conversation: \n${formatted}`
                    }]
                });
                // Format Model's output -- key-value format
                const modelReply = { handle: `${modelName}`, message: response.message.content, timestamp: { seconds: Date.now() / 1000}};
                io.sockets.emit('chat', modelReply);
            } catch (error) {
                console.error('Error in /summarize: ', error);
            }
            return ; // stop, no save to db
        } 

        // CHECK /question command
        if (userMessage.toLowerCase().startsWith('/question')){
            try {
                const question = userMessage.slice('/question'.length).trim();
                io.sockets.emit('typing', `${modelName}`);

                const response = await ollama.chat({
                    model: modelName,
                    messages: [{
                        role: 'user',
                        content: question
                    }]
                });
                const modelReply = { handle: `${modelName}`, message: response.message.content, timestamp: { seconds: Date.now() / 1000}};
                io.sockets.emit('chat', modelReply);
            } catch (error) {
                console.error('Error in /question: ', error);
            }
            return ; // stop, no save to db
        }

        //  /environment command ---
        if (userMessage.toLowerCase() === '/environment') {
            try {
                io.sockets.emit('typing', `${modelName}`);

                // fetch sensor data from Realtime Database
                const snapshot = await get(ref(realtimeDB, 'Sensor'));  // look at Sensor node in the Realtime DB Tree
                // get snapshot's value & stringify in JSON
                const sensorData = snapshot.val();
                // show sensor data on chat
                const sensorMSG = { handle: `SENSOR DATA`, 
                                    message: `LDR: ${sensorData.ldr_data}\n, 
                                              Switch: ${sensorData.switch}\n, 
                                              Voltage: ${sensorData.voltage}. `,
                                    timestamp: { seconds: Date.now() / 1000 } };
                io.sockets.emit('chat', sensorMSG);

                const response = await ollama.chat({
                    model: modelName,
                    messages: [{ 
                        role: 'user', 
                        content: `Given this IoT sensor data: 
                                ${JSON.stringify(sensorData)}. Summarize the current environment conditions.` 
                            }]
                });
                
                const aiReply = { handle: `${modelName}`, message: response.message.content, timestamp: { seconds: Date.now() / 1000 } };
                io.sockets.emit('chat', aiReply);

            } catch (error) {
                console.error('Error in /environment:', error);
            }
            return;
        }


        // NORMAL CHAT MESSAGE
        try {
            if (await isToxic(data.message)) { 
                data.message = '*****';
                console.log(`Toxic message detected from ${data.handle}: "${data.message}"`);
            }
        } catch (error) {
            console.error('Error checking toxic messages: ', error);            
        } 
        finally {
            // On message sent, save to collection
            try {
                const to_add_Message = await addDoc(collection(db, 'messages'),{
                    handle: data.handle,
                    message: data.message,
                    timestamp: serverTimestamp()
                });
            } catch (error) {
                console.error('Error saving messages to Firestore Collection: ', error);        
            }
            data.timestamp = { seconds: Date.now() / 1000}
            io.sockets.emit('chat', data);
        }
    });

    // Show typing
    socket.on('typing', function(data){
        socket.broadcast.emit('typing', data);
    });
});