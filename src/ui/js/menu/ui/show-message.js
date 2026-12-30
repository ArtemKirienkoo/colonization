function showMessage(text) {
            // Create message element
            const messageDiv = document.createElement('div');
            messageDiv.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: rgba(231, 76, 60, 0.95); color: #fff; padding: 20px 40px; border-radius: 10px; font-size: 1.2em; font-weight: bold; z-index: 9999; box-shadow: 0 0 30px rgba(231, 76, 60, 0.5); border: 2px solid #fff;';
            messageDiv.textContent = text;
            document.body.appendChild(messageDiv);
            
            // Remove after 2 seconds
            setTimeout(() => {
                messageDiv.style.transition = 'opacity 0.5s';
                messageDiv.style.opacity = '0';
                setTimeout(() => messageDiv.remove(), 500);
            }, 2000);
        }
