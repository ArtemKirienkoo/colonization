        document.write('<script src="' + (location.protocol === 'file:'
            ? '../../node_modules/socket.io-client/dist/socket.io.min.js'
            : '/socket.io/socket.io.js') + '"><\/script>');
