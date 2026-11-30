/*
 * Change API_BASE_URL after deploying the backend. Example:
 * API_BASE_URL: 'https://your-backend.onrender.com/api'
 */
var APP_CONFIG = {
  API_BASE_URL: 'https://library-management-backend-p4w6.onrender.com/api'
};

(function () {
  'use strict';

  angular.module('libraryApp', ['ngRoute'])
    .config(['$routeProvider', '$locationProvider', function ($routeProvider, $locationProvider) {
      $routeProvider
        .when('/home', { templateUrl: 'views/home.html', controller: 'HomeController', controllerAs: 'vm' })
        .when('/books', { templateUrl: 'views/books.html', controller: 'BooksController', controllerAs: 'vm' })
        .when('/student', { templateUrl: 'views/student.html', controller: 'StudentController', controllerAs: 'vm' })
        .when('/admin-login', { templateUrl: 'views/admin-login.html', controller: 'AdminLoginController', controllerAs: 'vm' })
        .when('/admin', { templateUrl: 'views/admin-dashboard.html', controller: 'AdminDashboardController', controllerAs: 'vm' })
        .otherwise({ redirectTo: '/home' });
      $locationProvider.hashPrefix('');
    }])
    .factory('ApiService', ['$http', function ($http) {
      var api = APP_CONFIG.API_BASE_URL;
      function endpoint(path) { return api + path; }
      return {
        getBooks: function () { return $http.get(endpoint('/books')); },
        searchBooks: function (query) { return $http.get(endpoint('/books/search'), { params: { query: query } }); },
        addBook: function (book) { return $http.post(endpoint('/books'), book); },
        updateBook: function (book) { return $http.put(endpoint('/books/' + book.id), book); },
        deleteBook: function (id) { return $http.delete(endpoint('/books/' + id)); },
        getStudents: function () { return $http.get(endpoint('/users')); },
        getRecords: function () { return $http.get(endpoint('/borrow-records')); },
        requestBorrow: function (request) { return $http.post(endpoint('/borrow-records'), request); },
        approveRecord: function (id) { return $http.put(endpoint('/borrow-records/' + id + '/approve')); },
        returnBook: function (id) { return $http.put(endpoint('/borrow-records/' + id + '/return')); },
        getStats: function () { return $http.get(endpoint('/dashboard/stats')); }
      };
    }])
    .factory('SessionService', ['$window', function ($window) {
      var key = 'libraryAdminLoggedIn';
      return {
        isAdmin: function () { return $window.sessionStorage.getItem(key) === 'true'; },
        login: function () { $window.sessionStorage.setItem(key, 'true'); },
        logout: function () { $window.sessionStorage.removeItem(key); }
      };
    }])
    .factory('AlertService', ['$rootScope', function ($rootScope) {
      $rootScope.globalAlert = {};
      return {
        show: function (type, message) { $rootScope.globalAlert = { type: type, message: message }; },
        clear: function () { $rootScope.globalAlert = {}; },
        errorMessage: function (response, fallback) {
          return (response.data && response.data.message) || fallback;
        }
      };
    }])
    .controller('MainController', ['$rootScope', '$location', 'SessionService', 'AlertService',
      function ($rootScope, $location, SessionService, AlertService) {
        var vm = this;
        vm.alert = $rootScope.globalAlert;
        $rootScope.$watch('globalAlert', function (value) { vm.alert = value; });
        vm.isAdmin = SessionService.isAdmin();
        vm.clearAlert = AlertService.clear;
        vm.logout = function () {
          SessionService.logout();
          vm.isAdmin = false;
          AlertService.show('info', 'You have been logged out.');
          $location.path('/home');
        };
        $rootScope.$on('adminLogin', function () { vm.isAdmin = true; });
      }])
    .controller('HomeController', ['ApiService', function (ApiService) {
      var vm = this;
      vm.loading = true;
      vm.books = [];
      ApiService.getBooks().then(function (response) {
        vm.books = response.data.slice(0, 3);
      }).finally(function () { vm.loading = false; });
    }])
    .controller('BooksController', ['ApiService', 'AlertService', function (ApiService, AlertService) {
      var vm = this;
      vm.loading = true;
      vm.books = [];
      vm.query = '';
      vm.load = function () {
        vm.loading = true;
        var request = vm.query ? ApiService.searchBooks(vm.query) : ApiService.getBooks();
        request.then(function (response) { vm.books = response.data; })
          .catch(function (error) { AlertService.show('danger', AlertService.errorMessage(error, 'Could not load books.')); })
          .finally(function () { vm.loading = false; });
      };
      vm.load();
    }])
    .controller('StudentController', ['ApiService', 'AlertService', function (ApiService, AlertService) {
      var vm = this;
      vm.loading = true;
      vm.submitting = false;
      vm.students = [];
      vm.books = [];
      vm.records = [];
      vm.selectedStudentId = null;
      vm.selectedBookId = null;
      vm.load = function () {
        vm.loading = true;
        ApiService.getStudents().then(function (response) {
          vm.students = response.data;
          if (!vm.selectedStudentId && vm.students.length) vm.selectedStudentId = vm.students[0].id;
        });
        ApiService.getBooks().then(function (response) { vm.books = response.data; });
        ApiService.getRecords().then(function (response) { vm.records = response.data; })
          .catch(function (error) { AlertService.show('danger', AlertService.errorMessage(error, 'Could not load borrowing data.')); })
          .finally(function () { vm.loading = false; });
      };
      vm.borrow = function () {
        if (!vm.selectedStudentId || !vm.selectedBookId) {
          AlertService.show('warning', 'Please choose a student and an available book.');
          return;
        }
        vm.submitting = true;
        ApiService.requestBorrow({ userId: vm.selectedStudentId, bookId: vm.selectedBookId })
          .then(function () {
            AlertService.show('success', 'Borrow request sent to the librarian for approval.');
            vm.selectedBookId = null;
            vm.load();
          })
          .catch(function (error) { AlertService.show('danger', AlertService.errorMessage(error, 'Could not send the request.')); })
          .finally(function () { vm.submitting = false; });
      };
      vm.studentName = function (id) {
        var student = vm.students.find(function (item) { return item.id === id; });
        return student ? student.name : 'Student #' + id;
      };
      vm.bookTitle = function (id) {
        var book = vm.books.find(function (item) { return item.id === id; });
        return book ? book.title : 'Book #' + id;
      };
      vm.load();
    }])
    .controller('AdminLoginController', ['$rootScope', '$location', 'SessionService', 'AlertService',
      function ($rootScope, $location, SessionService, AlertService) {
        var vm = this;
        vm.credentials = {};
        vm.login = function () {
          if (vm.credentials.username === 'admin' && vm.credentials.password === 'admin123') {
            SessionService.login();
            $rootScope.$broadcast('adminLogin');
            AlertService.show('success', 'Welcome, Librarian.');
            $location.path('/admin');
          } else {
            AlertService.show('danger', 'Incorrect username or password.');
          }
        };
      }])
    .controller('AdminDashboardController', ['$location', 'ApiService', 'SessionService', 'AlertService',
      function ($location, ApiService, SessionService, AlertService) {
        var vm = this;
        if (!SessionService.isAdmin()) {
          AlertService.show('warning', 'Please log in as admin to access the dashboard.');
          $location.path('/admin-login');
          return;
        }
        vm.loading = true;
        vm.saving = false;
        vm.stats = {};
        vm.books = [];
        vm.students = [];
        vm.records = [];
        vm.form = { available: true };
        vm.editing = false;
        vm.load = function () {
          vm.loading = true;
          ApiService.getStats().then(function (response) { vm.stats = response.data; });
          ApiService.getBooks().then(function (response) { vm.books = response.data; });
          ApiService.getStudents().then(function (response) { vm.students = response.data; });
          ApiService.getRecords().then(function (response) { vm.records = response.data; })
            .catch(function (error) { AlertService.show('danger', AlertService.errorMessage(error, 'Could not load the dashboard.')); })
            .finally(function () { vm.loading = false; });
        };
        vm.saveBook = function () {
          vm.saving = true;
          var action = vm.editing ? ApiService.updateBook(vm.form) : ApiService.addBook(vm.form);
          action.then(function () {
            AlertService.show('success', vm.editing ? 'Book updated successfully.' : 'Book added successfully.');
            vm.cancelEdit(); vm.load();
          }).catch(function (error) { AlertService.show('danger', AlertService.errorMessage(error, 'Could not save book.')); })
            .finally(function () { vm.saving = false; });
        };
        vm.editBook = function (book) { vm.form = angular.copy(book); vm.editing = true; window.scrollTo({ top: 0, behavior: 'smooth' }); };
        vm.cancelEdit = function () { vm.form = { available: true }; vm.editing = false; };
        vm.deleteBook = function (book) {
          if (!window.confirm('Delete "' + book.title + '"?')) return;
          ApiService.deleteBook(book.id).then(function () {
            AlertService.show('success', 'Book deleted.'); vm.load();
          }).catch(function (error) { AlertService.show('danger', AlertService.errorMessage(error, 'Could not delete book.')); });
        };
        vm.approve = function (record) {
          ApiService.approveRecord(record.id).then(function () { AlertService.show('success', 'Request approved and book issued.'); vm.load(); })
            .catch(function (error) { AlertService.show('danger', AlertService.errorMessage(error, 'Could not approve request.')); });
        };
        vm.returnBook = function (record) {
          ApiService.returnBook(record.id).then(function () { AlertService.show('success', 'Book marked as returned.'); vm.load(); })
            .catch(function (error) { AlertService.show('danger', AlertService.errorMessage(error, 'Could not mark return.')); });
        };
        vm.studentName = function (id) {
          var student = vm.students.find(function (item) { return item.id === id; });
          return student ? student.name : 'Student #' + id;
        };
        vm.bookTitle = function (id) {
          var book = vm.books.find(function (item) { return item.id === id; });
          return book ? book.title : 'Book #' + id;
        };
        vm.load();
      }]);
})();
