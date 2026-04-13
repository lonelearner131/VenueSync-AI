'use strict';

/**
 * VenueContext
 * 
 * A modular object storing simulated live data for the venue.
 * Demonstrates current wait times and user context contextually linked 
 * to the assistant's navigation logic.
 */
const VenueContext = {
    userLocation: 'Section 112',
    waitTimes: {
        restrooms: '5 mins',
        foodStand: '15 mins',
        merchandise: '2 mins'
    },
    
    /**
     * Retrieves an array of formatable key-value pairs for rendering.
     * @returns {Array} List of { label, value } objects
     */
    getContextData() {
        return [
            { label: 'Current Location', value: this.userLocation },
            { label: 'Restroom Wait', value: this.waitTimes.restrooms },
            { label: 'Food Stand Wait', value: this.waitTimes.foodStand },
            { label: 'Merch Wait', value: this.waitTimes.merchandise }
        ];
    }
};

/**
 * Renders the VenueContext data into the 'Live Venue Status' panel.
 */
function renderVenueStatus() {
    const statusContentEl = document.getElementById('status-content');
    if (!statusContentEl) return;

    // Clear existing content
    statusContentEl.innerHTML = '';

    const data = VenueContext.getContextData();

    data.forEach(item => {
        const row = document.createElement('div');
        row.className = 'status-item';
        
        const labelEl = document.createElement('span');
        labelEl.className = 'status-label';
        labelEl.textContent = item.label;
        
        const valueEl = document.createElement('span');
        valueEl.className = 'status-value';
        valueEl.textContent = item.value;

        row.appendChild(labelEl);
        row.appendChild(valueEl);
        statusContentEl.appendChild(row);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    // Initial Render of Live Stats
    renderVenueStatus();

    // Setup chat interactions (prevent page reload on submit)
    const chatForm = document.getElementById('chat-form');
    if (chatForm) {
        chatForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const input = document.getElementById('chat-input');
            if (input && input.value.trim() !== '') {
                // In a real app we would display user text and process response
                input.value = '';
            }
        });
    }
});
